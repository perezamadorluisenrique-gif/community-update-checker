import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
// @ts-expect-error plain JS tool without types
import { CACHE, loadPairs, ensureFile } from '../tools/corpus.mjs';

interface Side { tag: string; main: { url: string; sha256: string }; manifest: { url: string; sha256: string } }
interface Pair { id: string; group: string; before: Side; after: Side; expected: { gained: string[]; lost: string[]; newHosts: string[]; manifest: string[] } }
const pairs = (loadPairs() as { pairs: Pair[] }).pairs;

test('corpus lists 30 or more pairs with an expected answer each', () => {
  assert.ok(pairs.length >= 30);
  assert.ok(pairs.filter((p) => p.group === 'hand').length >= 10);
  for (const p of pairs) {
    for (const k of ['gained', 'lost', 'newHosts', 'manifest'] as const) assert.ok(Array.isArray(p.expected?.[k]), `${p.id} ${k}`);
    for (const side of [p.before, p.after]) for (const f of [side.main, side.manifest]) assert.match(f.sha256, /^[0-9a-f]{64}$/);
  }
});

// Needs the files; they are downloaded once by `node tools/corpus.mjs --check`. Skipped (with the reason) when they are not there and there is no network.
test('cached corpus files match their pinned SHA-256', async (t) => {
  if (!existsSync(CACHE)) {
    try {
      await ensureFile(pairs[0], 'before', 'manifest');
    } catch {
      t.skip('no tests/corpus/.cache and no network: run `node tools/corpus.mjs --check`');
      return;
    }
  }
  for (const p of pairs.slice(0, 3)) {
    for (const side of ['before', 'after'] as const) {
      const path = await ensureFile(p, side, 'main');
      assert.equal(createHash('sha256').update(readFileSync(path)).digest('hex'), p[side].main.sha256);
    }
  }
  assert.ok(existsSync(join(CACHE, `${pairs[0].id}@${pairs[0].before.tag}.js`)));
});
