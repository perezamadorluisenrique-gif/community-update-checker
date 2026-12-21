import test from 'node:test';
import assert from 'node:assert/strict';

import { detailLines, gainedLines, parseInspections } from '../src/inspect-ui.ts';
import type { Comparison } from '../src/inspect.ts';
import { ownerFlag, ownerLine, ownerNote } from '../src/owners-ui.ts';

const base: Comparison = { gained: [], lost: [], newHosts: [], mentioned: [], manifest: [], sizeRatio: 1, obfuscated: false };

test('a gained network capability names the new hosts', () => {
  const lines = gainedLines({ ...base, gained: ['network', 'run-programs'], newHosts: ['api.example.com'] });
  assert.equal(lines.length, 2);
  assert.match(lines[0], /web requests: api\.example\.com/);
  assert.doesNotMatch(lines[1], /example\.com/);
});

test('no change gives no lines, and the words never claim safety', () => {
  assert.deepEqual(gainedLines(base), []);
  assert.deepEqual(detailLines(base), []);
  const all = detailLines({ ...base, newHosts: ['a.io'], mentioned: ['b.io'], lost: ['network'], manifest: [{ field: 'author', from: 'x', to: 'y' }], sizeRatio: 3, obfuscated: true }).join(' ');
  assert.doesNotMatch(all, /\bsafe\b/i);
  // The owner-change texts (src/owners-ui.ts) follow the same rule; tests/owners-ui.test.ts checks all nine languages.
  const owner = { id: 'p', kind: 'handed' as const, fromRepo: 'a/p', toRepo: 'b/p', fromAuthor: 'A', toAuthor: 'B', at: 0 };
  assert.doesNotMatch([ownerFlag(owner), ownerLine(owner), ownerNote(owner)].join(' '), /\b(safe|secure|verified|trusted)\b/i);
  assert.match(all, /author changed: x → y/);
  assert.match(all, /3\.0×/);
});

test('saved results of the wrong shape are dropped, good ones kept', () => {
  const good = { ...base, gained: ['network'] };
  const m = parseInspections({ 'a@1': good, 'b@1': { ...good, gained: ['telepathy'] }, 'c@1': 'x', 'd@1': { ...good, sizeRatio: 'big' } });
  assert.deepEqual([...m.keys()], ['a@1']);
  assert.equal(parseInspections(null).size, 0);
});
