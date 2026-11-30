import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compare, inspect, looksObfuscated } from '../src/inspect.ts';
import type { PluginFiles } from '../src/inspect.ts';
// @ts-expect-error plain JS tool without types
import { loadPairs, ensureFile } from '../tools/corpus.mjs';

interface Pair { id: string; group: string; before: { tag: string }; after: { tag: string }; expected: { gained: string[]; lost: string[]; newHosts: string[]; manifest: string[] } }
const pairs = (loadPairs() as { pairs: Pair[] }).pairs;

// Pairs where the analyzer and the hand-written `expected` disagree and the expected answer looks wrong to us.
// They are reported as TODO (visible in every run), never silently passed, and `expected` is not edited: the
// owner of the corpus decides. Each entry says why.
const DISPUTED: Record<string, string> = {
  ink:
    'expected says ink 0.6.0 gains clipboard-and-external, but ink 0.5.7 already calls navigator.clipboard.writeText/write/read ' +
    '(tldraw copy and paste), so by the README rule ("only if the old version did not already have it") it is not gained; 0.6.0 adds openExternal within the same capability.',
};

const sorted = (xs: string[]) => [...xs].sort();

async function files(p: Pair, side: 'before' | 'after'): Promise<PluginFiles> {
  const main = readFileSync((await ensureFile(p, side, 'main')) as string, 'utf8');
  const manifest = readFileSync((await ensureFile(p, side, 'manifest')) as string, 'utf8');
  return { main, manifest };
}

// Downloads into tests/corpus/.cache once; skipped with the reason when there is neither cache nor network.
test('every corpus pair matches its hand-written expected answer', async (t) => {
  try {
    await ensureFile(pairs[0], 'before', 'main');
  } catch {
    t.skip('no tests/corpus/.cache and no network: run `node tools/corpus.mjs --check`');
    return;
  }
  let slowest = { id: '', ms: 0 };
  for (const p of pairs) {
    const before = await files(p, 'before');
    const after = await files(p, 'after');
    const start = performance.now();
    const c = compare(before, after);
    const ms = performance.now() - start;
    if (ms > slowest.ms) slowest = { id: p.id, ms };
    const got = { gained: c.gained, lost: c.lost, newHosts: c.newHosts, manifest: sorted(c.manifest.map((m) => m.field)) };
    const want = { gained: sorted(p.expected.gained), lost: sorted(p.expected.lost), newHosts: sorted(p.expected.newHosts), manifest: sorted(p.expected.manifest) };
    await t.test(`${p.id} ${p.before.tag} -> ${p.after.tag}`, { todo: DISPUTED[p.id] }, () => {
      assert.deepEqual({ ...got, gained: sorted(got.gained), lost: sorted(got.lost) }, want);
      assert.equal(c.obfuscated, false, 'ordinary bundles are not obfuscated');
      if (p.group === 'auto') assert.deepEqual(c.gained, [], 'no new capability in the auto group');
    });
  }
  t.diagnostic(`slowest compare: ${slowest.id} ${slowest.ms.toFixed(0)} ms`);
  // Two ~5 MB files (Excalidraw) take about half a second here; a regex gone quadratic would take minutes.
  assert.ok(slowest.ms < 10_000, `compare took ${slowest.ms.toFixed(0)} ms on ${slowest.id}`);
});

// Small synthetic snippets, one per rule.
const caps = (code: string) => inspect(code).capabilities;
const files1 = (main: string, manifest = '{}'): PluginFiles => ({ main, manifest });

test('network: global fetch, XMLHttpRequest, WebSocket, requestUrl and Obsidian request, also minified', () => {
  for (const code of [
    'fetch(url)',
    'await window.fetch(u)',
    'globalThis.fetch(u)',
    'const f=globalThis.fetch.bind(globalThis)',
    'new XMLHttpRequest()',
    'new WebSocket(u)',
    'requestUrl({url})',
    '(0,import_obsidian.requestUrl)({url})',
    '(0,Nt.request)({url:u})',
    'import_obsidian.request({url})',
    'const h=require("https")',
  ]) assert.deepEqual(caps(code), ['network'], code);
});

test('fetch as a method of another object is not a web request', () => {
  assert.deepEqual(caps('this.cache.fetch(key); r.fetch(e,s)'), []);
});

test('fetch of a local path is not the internet', () => {
  assert.deepEqual(caps('fetch("/lib/app.css"); fetch(`app://local/x`)'), []);
  assert.deepEqual(caps('fetch("https://api.example.net/x")'), ['network']);
});

test('the word fetch inside data or prose is not a call', () => {
  assert.deepEqual(caps('const k={dog:["fetch","ball"],t:"go fetch(the ball)"}'), []);
});

test('files, programs and dynamic code', () => {
  assert.deepEqual(caps('const fs=require("fs")'), ['files-outside-vault']);
  assert.deepEqual(caps('import {readFile} from "node:fs/promises"'), ['files-outside-vault']);
  assert.deepEqual(caps('const cp=require("node:child_process")'), ['run-programs']);
  assert.deepEqual(caps('electron.shell.openPath(p)'), ['run-programs']);
  assert.deepEqual(caps('eval(src)'), ['dynamic-code']);
  assert.deepEqual(caps('const f=new Function("a","return a")'), ['dynamic-code']);
});

test('eval as a method name or a function name is not a call', () => {
  assert.deepEqual(caps('class P{eval(e){return e+1}}'), []);
  assert.deepEqual(caps('const o={eval(e){return e}};function eval2(){}'), []);
  assert.deepEqual(caps('x.eval(e)'), []);
});

test('clipboard counts only when used, not as an icon name', () => {
  assert.deepEqual(caps('setIcon(el,"lucide-clipboard-signature");const icons=["clipboard","clipboard-copy"]'), []);
  assert.deepEqual(caps('navigator.clipboard.writeText(t)'), ['clipboard-and-external']);
  assert.deepEqual(caps('electron.clipboard.readText()'), ['clipboard-and-external']);
  assert.deepEqual(caps('require("electron").shell.openExternal(u)'), ['clipboard-and-external']);
});

test('comments do not count, licence headers and @see included', () => {
  const code = '/*! @license MIT, uses eval(x) and require("fs") */\n// @see https://docs.example.org/fetch\nconst a=1;';
  assert.deepEqual(caps(code), []);
  assert.deepEqual(inspect(code).hosts, []);
  assert.deepEqual(inspect(code).mentioned, []);
});

test('a long run of data without spaces is ignored', () => {
  const blob = 'QUJD'.repeat(60) + 'require("child_process")fetch(x)https://evil.example.net/' + 'QUJD'.repeat(10);
  const r = inspect(`const font="${blob}";`);
  assert.deepEqual(r.capabilities, []);
  assert.deepEqual(r.hosts, []);
});

test('hosts: URLs in code are used, documentation and namespaces are mentioned', () => {
  const r = inspect(
    'const api="https://api.sync.example.net/v1";' +
      'const ns="http://www.w3.org/2000/svg";' +
      'const s="https://json-schema.org/draft-07/schema";' +
      'const help="See [the docs](https://docs.someone.io/page) for details";' +
      'el.innerHTML=`<a href="https://shop.someone.io">Buy</a>`;' +
      'const tpl=`wss://${host}/socket`;',
  );
  assert.deepEqual(r.hosts, ['api.sync.example.net', 'shop.someone.io']);
  assert.deepEqual(r.mentioned, ['docs.someone.io', 'json-schema.org', 'www.w3.org']);
});

test('compare: gained, lost, new hosts, manifest and size', () => {
  const c = compare(
    files1('const fs=require("fs");', '{"author":"A","minAppVersion":"1.0.0"}'),
    files1('fetch("https://new.example.net/x");', '{"author":"B","minAppVersion":"1.0.0","fundingUrl":"https://f.example.net"}'),
  );
  assert.deepEqual(c.gained, ['network']);
  assert.deepEqual(c.lost, ['files-outside-vault']);
  assert.deepEqual(c.newHosts, ['new.example.net']);
  assert.deepEqual(c.manifest.map((m) => m.field), ['author', 'fundingUrl']);
  assert.ok(c.sizeRatio > 1);
  assert.equal(c.obfuscated, false);
});

test('a host the old version already named is not new', () => {
  const c = compare(files1('const u="https://a.example.net/x";'), files1('fetch("https://a.example.net/y")'));
  assert.deepEqual(c.newHosts, []);
});

test('obfuscated code is flagged: javascript-obfuscator names and encoded string arrays', () => {
  const hexNames = Array.from({ length: 50 }, (_, i) => `var _0x${(0x1a2b3c + i * 7919).toString(16)}=_0x4e5f6a(${i});`).join('');
  assert.ok(looksObfuscated(inspect(hexNames).obfuscation));
  // Pseudo-random base64 strings, as an encoded string array holds.
  let seed = 7;
  const b64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const rand = () => b64[((seed = (seed * 1103515245 + 12345) % 2147483648) >>> 16) % 64];
  const arr = Array.from({ length: 60 }, () => `"${Array.from({ length: 16 }, rand).join('')}"`).join(',');
  assert.ok(looksObfuscated(inspect(`var a=[${arr}];function b(c){return a[c]}`).obfuscation));
  const plain = Array.from({ length: 60 }, (_, i) => `"setting${i}Enabled","showStatusBar","folderNoteName"`).join(',');
  assert.equal(looksObfuscated(inspect(`var a=[${plain}];`).obfuscation), false);
});
