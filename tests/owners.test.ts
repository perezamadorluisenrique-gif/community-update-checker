import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { EMPTY_OWNERS, OWNER_WINDOW_DAYS, accountOf, classifyOwnerChange, daysSince, handedEvent, observeOwners, parseOwners, recentOwnerEvents, sameAuthor } from '../src/owners.ts';
import type { OwnerState } from '../src/owners.ts';

interface Change {
  id: string;
  from: string;
  to: string;
  authorFrom: string;
  authorTo: string;
  ownerChanged: boolean;
}
// Real changes from the directory's own history (see the fixture's `source`).
const real = JSON.parse(fs.readFileSync(new URL('./fixtures/repo-changes.json', import.meta.url), 'utf8')) as Record<'handed' | 'archive' | 'sameAuthor' | 'coauthor' | 'rename', Change[]>;
const kindOf = (c: Change) => classifyOwnerChange({ repo: c.from, author: c.authorFrom }, { repo: c.to, author: c.authorTo });

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 21);

test('the 7 real hand-overs of the top 500 are "handed", the 6 moves to community-archive are "archived"', () => {
  assert.equal(real.handed.length, 7);
  for (const c of real.handed) assert.equal(kindOf(c), 'handed', `${c.id}: ${c.from} -> ${c.to}`);
  assert.equal(real.archive.length, 6);
  for (const c of real.archive) assert.equal(kindOf(c), 'archived', c.id);
});

test('20 real moves of the same person never come out as "changed hands"', () => {
  assert.equal(real.sameAuthor.length, 20);
  for (const c of real.sameAuthor) assert.equal(kindOf(c), 'moved', `${c.id}: ${c.from} -> ${c.to} (${c.authorFrom} / ${c.authorTo})`);
});

test('a co-author joining or the author naming the earlier one is still a move', () => {
  assert.ok(real.coauthor.length >= 3);
  for (const c of real.coauthor) assert.equal(kindOf(c), 'moved', c.id);
});

test('a rename inside the same account is not an event', () => {
  assert.equal(real.rename.length, 5);
  for (const c of real.rename) assert.equal(kindOf(c), null, c.id);
  assert.equal(classifyOwnerChange({ repo: 'Quorafind/x', author: 'a' }, { repo: 'quorafind/y', author: 'b' }), null);
});

test('leaving an archive account is "maintained", and an unknown author never makes a hand-over', () => {
  assert.equal(classifyOwnerChange({ repo: 'community-archive/x', author: 'Obsidian Community Archive' }, { repo: 'newperson/x', author: 'New Person' }), 'maintained');
  assert.equal(classifyOwnerChange({ repo: 'a/x', author: '' }, { repo: 'b/x', author: 'Someone' }), 'moved');
  assert.equal(classifyOwnerChange({ repo: 'a/x', author: 'Someone' }, { repo: 'b/x', author: '' }), 'moved');
});

test('author names compare without case, spaces or dashes, and as lists', () => {
  assert.ok(sameAuthor('martindampier', 'martin-dampier'));
  assert.ok(sameAuthor('Chris Kerr', 'Chris Kerr, Erika Rice Scherpelz'));
  assert.ok(sameAuthor('RainCat1998', 'mnaoumov (created by RainCat1998)'));
  assert.ok(!sameAuthor('OfficerHalf', 'Nathonius'));
  assert.ok(!sameAuthor('Al', 'Alice Smith'), 'a short name is not looked for inside another');
  assert.equal(accountOf('Mara-Li/obsidian-x'), 'mara-li');
});

const ids = new Set(['p']);
const at = (repo: string, author: string) => new Map([['p', { repo, author }]]);
const none = new Map<string, number>();

test('the first reading records the plugin and raises nothing', () => {
  const s = observeOwners(EMPTY_OWNERS, at('a/p', 'A'), none, ids, NOW);
  assert.deepEqual(s.events, []);
  assert.deepEqual(s.seen.p, { repo: 'a/p', author: 'A', since: NOW });
  // The same reading again changes nothing, and gives back the same object.
  assert.equal(observeOwners(s, at('a/p', 'A'), none, ids, NOW + DAY), s);
});

test('a change of account is an event with the facts, kept 90 days then dropped', () => {
  let s = observeOwners(EMPTY_OWNERS, at('OfficerHalf/obsidian-collapse-all', 'OfficerHalf'), none, ids, NOW);
  s = observeOwners(s, at('nathonius/obsidian-collapse-all', 'Nathonius'), none, ids, NOW + 3 * DAY);
  assert.equal(s.events.length, 1);
  assert.deepEqual(s.events[0], { id: 'p', kind: 'handed', fromRepo: 'OfficerHalf/obsidian-collapse-all', toRepo: 'nathonius/obsidian-collapse-all', fromAuthor: 'OfficerHalf', toAuthor: 'Nathonius', at: NOW + 3 * DAY });
  const now = NOW + 10 * DAY;
  assert.equal(handedEvent(recentOwnerEvents(s, 'p', now))?.toRepo, 'nathonius/obsidian-collapse-all');
  assert.equal(daysSince(s.events[0], now), 7);
  assert.equal(recentOwnerEvents(s, 'p', NOW + (3 + OWNER_WINDOW_DAYS) * DAY).length, 0);
  const later = observeOwners(s, at('nathonius/obsidian-collapse-all', 'Nathonius'), none, ids, NOW + (4 + OWNER_WINDOW_DAYS) * DAY);
  assert.deepEqual(later.events, []);
});

test('nothing is invented when the listing disappears for a day, and no event repeats', () => {
  let s = observeOwners(EMPTY_OWNERS, at('a/p', 'A'), none, ids, NOW);
  s = observeOwners(s, new Map(), none, ids, NOW + DAY);
  assert.equal(s.seen.p.repo, 'a/p');
  s = observeOwners(s, at('b/p', 'B'), none, ids, NOW + 2 * DAY);
  s = observeOwners(s, at('b/p', 'B'), none, ids, NOW + 3 * DAY);
  assert.equal(s.events.length, 1);
});

test('uninstalled plugins are forgotten', () => {
  let s = observeOwners(EMPTY_OWNERS, at('a/p', 'A'), none, ids, NOW);
  s = observeOwners(s, at('b/p', 'B'), none, ids, NOW + DAY);
  s = observeOwners(s, new Map(), none, new Set(), NOW + 2 * DAY);
  assert.deepEqual(s, { seen: {}, events: [] });
});

test('after a move to an archive, a new release says "maintained again" once', () => {
  let s = observeOwners(EMPTY_OWNERS, at('obsidian-community/obsidian-kanban', 'mgmeyers'), none, ids, NOW);
  s = observeOwners(s, at('community-archive/obsidian-kanban', 'Obsidian Community Archive'), none, ids, NOW + DAY);
  assert.equal(s.events.at(-1)?.kind, 'archived');
  // A release older than the move changes nothing.
  assert.equal(observeOwners(s, at('community-archive/obsidian-kanban', 'Obsidian Community Archive'), new Map([['p', NOW]]), ids, NOW + 2 * DAY), s);
  const again = observeOwners(s, at('community-archive/obsidian-kanban', 'Obsidian Community Archive'), new Map([['p', NOW + 5 * DAY]]), ids, NOW + 6 * DAY);
  assert.deepEqual(again.events.map((e) => e.kind), ['archived', 'maintained']);
  assert.deepEqual(recentOwnerEvents(again, 'p', NOW + 7 * DAY).map((e) => e.kind), ['maintained']);
  const twice = observeOwners(again, at('community-archive/obsidian-kanban', 'Obsidian Community Archive'), new Map([['p', NOW + 5 * DAY]]), ids, NOW + 8 * DAY);
  assert.equal(twice.events.length, 2);
});

test('after a move to an archive, the repository leaving it is "maintained again" by the new account', () => {
  let s = observeOwners(EMPTY_OWNERS, at('community-archive/x', 'Obsidian Community Archive'), none, ids, NOW);
  assert.deepEqual(s.events, [], 'already archived when first seen: nothing to report');
  s = observeOwners(s, at('heir/x', 'Heir'), none, ids, NOW + DAY);
  assert.deepEqual(s.events.map((e) => [e.kind, e.toRepo]), [['maintained', 'heir/x']]);
});

test('saved state of the wrong shape is dropped, good state is kept', () => {
  assert.equal(parseOwners(null, NOW), EMPTY_OWNERS);
  assert.equal(parseOwners('x', NOW), EMPTY_OWNERS);
  const good: OwnerState = { seen: { p: { repo: 'a/p', author: 'A', since: NOW } }, events: [{ id: 'p', kind: 'handed', fromRepo: 'a/p', toRepo: 'b/p', fromAuthor: 'A', toAuthor: 'B', at: NOW - DAY }] };
  assert.deepEqual(parseOwners(JSON.parse(JSON.stringify(good)), NOW), good);
  const dirty = {
    seen: { p: good.seen.p, q: { repo: 5 }, r: null },
    events: [good.events[0], { ...good.events[0], kind: 'bogus' }, { ...good.events[0], at: 'x' }, { ...good.events[0], at: NOW - 200 * DAY }, 7],
  };
  const parsed = parseOwners(dirty, NOW);
  assert.deepEqual(Object.keys(parsed.seen), ['p']);
  assert.equal(parsed.events.length, 1);
});
