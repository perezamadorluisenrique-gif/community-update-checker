import { test } from 'node:test';
import assert from 'node:assert/strict';

import { MAX_CHANGES, counts, needsScan, parseHistory, prune, record, rows, scan, toMarkdown } from '../src/capabilities.ts';
import type { CapabilityHistory, NoteText } from '../src/capabilities.ts';

test('the first read is a baseline: every capability dated "at least since" that version', () => {
  const r = record(undefined, '1.0.0', 100, ['run-programs', 'network'], 5);
  assert.deepEqual(r.capabilities, ['network', 'run-programs']);
  assert.deepEqual(r.since.network, { version: '1.0.0', date: 5, baseline: true });
  assert.deepEqual(r.changes, []);
});

test('an update dates what it brings, keeps what stays and logs what goes', () => {
  const a = record(undefined, '1.0.0', 100, ['network', 'clipboard-and-external'], 5);
  const b = record(a, '1.1.0', 120, ['network', 'run-programs'], 9);
  assert.deepEqual(b.since.network, { version: '1.0.0', date: 5, baseline: true });
  assert.deepEqual(b.since['run-programs'], { version: '1.1.0', date: 9 });
  assert.equal(b.since['clipboard-and-external'], undefined);
  assert.deepEqual(b.changes, [{ version: '1.1.0', date: 9, gained: ['run-programs'], lost: ['clipboard-and-external'] }]);
  const c = record(b, '1.1.1', 121, ['network', 'run-programs'], 10);
  assert.equal(c.changes, b.changes, 'no change, no entry');
});

test('the change log keeps the newest entries only', () => {
  let r = record(undefined, '0', 1, [], 0);
  for (let i = 1; i <= MAX_CHANGES + 5; i++) r = record(r, String(i), 1, i % 2 ? ['network'] : [], i);
  assert.equal(r.changes.length, MAX_CHANGES);
  assert.equal(r.changes[0].version, String(MAX_CHANGES + 5));
});

test('a plugin is read again when its version or size changes', () => {
  const r = record(undefined, '1.0.0', 100, [], 0);
  assert.equal(needsScan(undefined, '1.0.0', 100), true);
  assert.equal(needsScan(r, '1.0.0', 100), false);
  assert.equal(needsScan(r, '1.0.1', 100), true);
  assert.equal(needsScan(r, '1.0.0', 101), true);
});

test('saved history is read back and junk is dropped', () => {
  const good = record(record(undefined, '1', 1, ['network'], 1), '2', 2, ['network', 'dynamic-code'], 2);
  const back = parseHistory(JSON.parse(JSON.stringify({ good, bad: { version: 3 }, odd: { ...good, capabilities: ['network', 'teleport'] } })));
  assert.deepEqual(back.good, good);
  assert.equal(back.bad, undefined);
  assert.deepEqual(back.odd.capabilities, ['network']);
  assert.deepEqual(parseHistory(null), {});
  assert.deepEqual(Object.keys(prune(back, ['good'])), ['good']);
});

const installed = [
  { id: 'b', name: 'Beta', version: '2.0.0' },
  { id: 'a', name: 'Alpha', version: '1.0.0' },
  { id: 'c', name: 'Gamma', version: '1.0.0' },
  { id: 'd', name: 'Delta', version: '3.0.0' },
];
const history: CapabilityHistory = {
  a: record(undefined, '1.0.0', 1, ['network'], 0),
  b: record(undefined, '2.0.0', 1, ['network', 'run-programs'], 0),
  c: record(undefined, '1.0.0', 1, [], 0),
  d: record(undefined, '2.0.0', 1, ['network'], 0),
};

test('rows are filtered by capability and sorted by name; an outdated read shows as pending', () => {
  assert.deepEqual(rows(installed, history, 'all').map((r) => r.id), ['a', 'b', 'd', 'c']);
  assert.deepEqual(rows(installed, history, 'network').map((r) => r.id), ['a', 'b']);
  assert.deepEqual(rows(installed, history, 'run-programs').map((r) => r.id), ['b']);
  assert.deepEqual(rows(installed, history, 'none').map((r) => r.id), ['c']);
  const d = rows(installed, history, 'all').find((r) => r.id === 'd');
  assert.equal(d?.pending, true);
  assert.deepEqual(d?.capabilities, []);
  assert.equal(counts(rows(installed, history, 'all')).network, 2);
});

test('the note is a Markdown table with "since" on every capability, pipes escaped', () => {
  const text: NoteText = {
    title: 'What each plugin can do',
    intro: 'Read from main.js',
    plugin: 'Plugin',
    version: 'Version',
    can: 'Can',
    nothing: 'Nothing spotted',
    pending: 'Not read yet',
    label: (c) => c,
    since: (s) => (s.baseline ? `at least since ${s.version}` : `since ${s.version}`),
  };
  const list = rows([...installed, { id: 'e', name: 'Pipe | Name', version: '1' }], history, 'all');
  const md = toMarkdown(list, text, '2026-12-01');
  assert.match(md, /^# What each plugin can do\n/);
  assert.match(md, /\| Beta \| 2\.0\.0 \| network \(at least since 2\.0\.0\); run-programs \(at least since 2\.0\.0\) \|/);
  assert.match(md, /\| Gamma \| 1\.0\.0 \| Nothing spotted \|/);
  assert.match(md, /\| Delta \| 3\.0\.0 \| Not read yet \|/);
  assert.match(md, /\| Pipe \\\| Name \|/);
});

// A plugin-like bundle of about `size` characters: code, strings, comments, regexes, templates.
function bundle(size: number, seed: number): string {
  const parts: string[] = [];
  let n = 0;
  for (let i = 0; n < size; i++) {
    const k = seed * 7919 + i;
    const block = `/* block ${k} */\nvar m${k}=function(e,t){"use strict";const n${k}=e.querySelector("div.item-${k}");if(/^[a-z]+\\d*$/i.test(t))return \`value \${t} of ${k}\`;for(let r=0;r<e.length;r++){n${k}.setAttribute('data-x', String(r*${k % 97}));}return {key:"k${k}",label:'Label ${k}',url:"https://example.com/${k}"}};// end ${k}\n`;
    parts.push(block);
    n += block.length;
  }
  if (seed % 3 === 0) parts.push('require("child_process");');
  if (seed % 2 === 0) parts.push('fetch("https://api.service.dev/v1");');
  return parts.join('');
}

test('the first scan of 100 plugins of 500 KB takes under 3 s, in slices under 50 ms', async () => {
  const files = Array.from({ length: 100 }, (_, i) => bundle(500_000, i + 1));
  const slices: number[] = [];
  let sliceStart = performance.now();
  const found = new Map<string, string[]>();
  const t0 = performance.now();
  const read = await scan(
    files.map((_, i) => `p${i}`),
    {
      read: (id) => Promise.resolve(files[Number(id.slice(1))]),
      now: () => performance.now(),
      pause: () =>
        new Promise<void>((resolve) => {
          slices.push(performance.now() - sliceStart);
          setImmediate(() => {
            sliceStart = performance.now();
            resolve();
          });
        }),
      alive: () => true,
    },
    (id, caps) => found.set(id, caps),
  );
  slices.push(performance.now() - sliceStart);
  const total = performance.now() - t0;
  assert.equal(read, 100);
  assert.ok(total < 3000, `total ${total.toFixed(0)} ms`);
  const worst = Math.max(...slices);
  console.log(`scan: ${total.toFixed(0)} ms, longest slice ${worst.toFixed(1)} ms, ${slices.length} slices`);
  assert.ok(worst < 50, `longest slice ${worst.toFixed(1)} ms`);
  assert.deepEqual(found.get('p2'), ['run-programs']);
  assert.deepEqual(found.get('p1'), ['network']);
  assert.deepEqual(found.get('p0'), []);
});

test('the scan stops when it is no longer wanted and skips unreadable plugins', async () => {
  let alive = true;
  const seen: string[] = [];
  const read = await scan(
    ['x', 'gone', 'y', 'z'],
    {
      read: (id) => Promise.resolve(id === 'gone' ? null : 'fetch("https://a.b.dev")'),
      now: () => 0,
      pause: () => Promise.resolve(),
      alive: () => alive,
    },
    (id) => {
      seen.push(id);
      if (id === 'y') alive = false;
    },
  );
  assert.deepEqual(seen, ['x', 'y']);
  assert.equal(read, 2);
});
