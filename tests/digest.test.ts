import assert from 'node:assert/strict';
import test from 'node:test';

import { WEEK_MS, appendBlock, buildDigest, dailyNotePath, digestDue, isoDay, weeklyChanges } from '../src/digest.ts';
import type { PluginReport } from '../src/report.ts';

const NOW = new Date(2026, 11, 13, 12, 0, 0).getTime();
const DAY = 86_400_000;

const report = (id: string, name: string, state: string, available = ''): PluginReport =>
  ({ plugin: { id, name, version: '1.0.0', enabled: true }, update: { state, available }, health: { flags: [] }, repo: '', failed: false, alternatives: [] }) as unknown as PluginReport;

test('a summary is due when none was written, or the last one is a week old', () => {
  assert.equal(digestDue(0, NOW), true);
  assert.equal(digestDue(NOW - WEEK_MS + 1000, NOW), false);
  assert.equal(digestDue(NOW - WEEK_MS, NOW), true);
  assert.equal(digestDue(NOW + DAY, NOW), true, 'a clock that went backwards must not silence it for good');
});

test('only installed plugins with a release in the last seven days, newest first', () => {
  const reports = [report('a', 'Alpha', 'current'), report('b', 'Beta', 'update', '2.0.0'), report('c', 'Gamma', 'current'), report('d', 'Delta', 'current')];
  const updated = new Map([
    ['a', NOW - 3 * DAY],
    ['b', NOW - 1 * DAY],
    ['c', NOW - 9 * DAY],
    ['zzz', NOW - DAY],
  ]);
  const got = weeklyChanges(reports, updated, NOW);
  assert.deepEqual(got.map((e) => e.name), ['Beta', 'Alpha']);
  assert.equal(got[0].available, '2.0.0');
  assert.equal(got[1].available, '');
});

test('nothing changed means nothing to write', () => {
  assert.equal(buildDigest([], 3, NOW), null);
});

test('the block says how many changed, since when, and what waits', () => {
  const block = buildDigest(
    [
      { name: 'Beta', releasedAt: NOW - DAY, available: '2.0.0' },
      { name: 'Alpha', releasedAt: NOW - 3 * DAY, available: '' },
    ],
    1,
    NOW,
  )!;
  assert.match(block, /^## Update Radar: this week\n\n2 of your plugins had a new release since 2026-12-06:\n\n/);
  assert.match(block, /- Beta: released 2026-12-12, update to 2\.0\.0 is ready/);
  assert.match(block, /- Alpha: released 2026-12-10\n/);
  assert.match(block, /Updates waiting to be installed: 1\.$/);
});

test('a long list is cut with a count', () => {
  const many = Array.from({ length: 20 }, (_, i) => ({ name: `P${i}`, releasedAt: NOW - i * 1000, available: '' }));
  const block = buildDigest(many, 0, NOW)!;
  assert.match(block, /\.\.\.and 5 more\./);
  assert.ok(!block.includes('P15'));
});

test('appending never changes the text before it', () => {
  const block = '## X\n\n- a';
  assert.equal(appendBlock('Hello\n', block), 'Hello\n\n## X\n\n- a\n');
  assert.equal(appendBlock('Hello', block), 'Hello\n\n## X\n\n- a\n');
  assert.equal(appendBlock('', block), '## X\n\n- a\n');
  assert.ok(appendBlock('keep me\n- [ ] task\n', block).startsWith('keep me\n- [ ] task\n'));
});

test('the daily note path follows the core plugin options', () => {
  const fmt = (f: string) => (f === 'YYYY-MM-DD' ? '2026-12-13' : f === 'YYYY/MM/DD' ? '2026/12/13' : 'x');
  assert.equal(dailyNotePath({}, fmt), '2026-12-13.md');
  assert.equal(dailyNotePath({ folder: 'Daily/', format: 'YYYY-MM-DD' }, fmt), 'Daily/2026-12-13.md');
  assert.equal(dailyNotePath({ folder: '/Journal', format: 'YYYY/MM/DD' }, fmt), 'Journal/2026/12/13.md');
  assert.equal(dailyNotePath({ folder: 5, format: '  ' }, fmt), '2026-12-13.md');
});

test('isoDay uses the local date', () => {
  assert.equal(isoDay(new Date(2026, 0, 5, 23, 59).getTime()), '2026-01-05');
});
