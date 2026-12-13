import test from 'node:test';
import assert from 'node:assert/strict';

import { appendDigest, dailyNotePath, marker, observe, parseState, recentChanges, renderDigest, weekKey } from '../src/digest.ts';
import type { VersionState } from '../src/digest.ts';

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 14, 9);
const p = (id: string, version: string, name = id) => ({ id, name, version });
const empty: VersionState = { versions: {}, log: [] };

test('the first run only records the baseline', () => {
  const s = observe(empty, [p('a', '1.0.0'), p('b', '2.0.0')], NOW);
  assert.deepEqual(s.versions, { a: '1.0.0', b: '2.0.0' });
  assert.deepEqual(s.log, []);
});

test('an update, a new plugin and no change', () => {
  const base = observe(empty, [p('a', '1.0.0'), p('b', '2.0.0')], NOW - 3 * DAY);
  assert.equal(observe(base, [p('a', '1.0.0'), p('b', '2.0.0')], NOW), base, 'same object when nothing changed');
  const s = observe(base, [p('a', '1.1.0'), p('b', '2.0.0'), p('c', '0.1.0', 'Cee')], NOW);
  assert.deepEqual(s.log.map((c) => [c.id, c.from, c.to]), [['a', '1.0.0', '1.1.0'], ['c', null, '0.1.0']]);
});

test('a removed plugin leaves no entry and is forgotten', () => {
  const base = observe(empty, [p('a', '1.0.0'), p('b', '2.0.0')], NOW);
  const s = observe(base, [p('a', '1.0.0')], NOW);
  assert.deepEqual(s.versions, { a: '1.0.0' });
  assert.deepEqual(s.log, []);
});

test('recentChanges keeps the window, merges a plugin that changed twice, drops a round trip', () => {
  const log = [
    { id: 'a', name: 'Alpha', from: '1.0.0', to: '1.1.0', at: NOW - 5 * DAY },
    { id: 'a', name: 'Alpha', from: '1.1.0', to: '1.2.0', at: NOW - 1 * DAY },
    { id: 'b', name: 'Beta', from: '1.0.0', to: '1.1.0', at: NOW - 6 * DAY },
    { id: 'b', name: 'Beta', from: '1.1.0', to: '1.0.0', at: NOW - 2 * DAY },
    { id: 'c', name: 'Old', from: '1.0.0', to: '2.0.0', at: NOW - 9 * DAY },
  ];
  assert.deepEqual(recentChanges(log, NOW).map((c) => [c.id, c.from, c.to]), [['a', '1.0.0', '1.2.0']]);
});

test('the log is pruned and parsed defensively', () => {
  const s = parseState({ versions: { a: '1', b: 5 }, log: [{ id: 'a', name: 'A', from: null, to: '1', at: NOW - 100 * DAY }, { id: 'a', name: 'A', from: '1', to: '2', at: NOW }, { nope: 1 }] }, NOW);
  assert.deepEqual(s.versions, { a: '1' });
  assert.equal(s.log.length, 1);
  assert.deepEqual(parseState(null, NOW), empty);
});

test('weekKey is the ISO week', () => {
  assert.equal(weekKey(new Date(2026, 11, 14)), '2026-W51');
  assert.equal(weekKey(new Date(2026, 11, 13)), '2026-W50');
  assert.equal(weekKey(new Date(2027, 0, 1)), '2026-W53');
  assert.equal(weekKey(new Date(2026, 0, 1)), '2026-W01');
});

const text = { heading: 'Update Radar: plugin changes', summary: 'Plugins that changed in the last 7 days: 2', added: 'new' };

test('the block lists each plugin and cannot inject links', () => {
  const md = renderDigest([{ id: 'a', name: 'Al [[x]]|pha', from: '1.0.0', to: '1.1.0', at: NOW }, { id: 'b', name: 'Bee', from: null, to: '0.1.0', at: NOW }], '2026-W51', text);
  assert.equal(md, '## Update Radar: plugin changes\n<!-- update-radar-week:2026-W51 -->\n\nPlugins that changed in the last 7 days: 2\n\n- **Al x pha** 1.0.0 → 1.1.0\n- **Bee** 0.1.0 (new)\n');
});

test('appendDigest adds once per week and keeps the note intact', () => {
  const block = '## H\n' + marker('2026-W51') + '\n';
  const once = appendDigest('Today\n\n', block, '2026-W51');
  assert.equal(once, 'Today\n\n' + block);
  assert.equal(appendDigest(once, block, '2026-W51'), once);
  assert.equal(appendDigest('', block, '2026-W51'), block);
});

test('dailyNotePath', () => {
  assert.equal(dailyNotePath('', '2026-12-14'), '2026-12-14.md');
  assert.equal(dailyNotePath('/Journal/Days/', '2026-12-14'), 'Journal/Days/2026-12-14.md');
  assert.equal(dailyNotePath(undefined, 'x.md'), 'x.md');
});
