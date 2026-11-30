#!/usr/bin/env node
// The corpus of real plugin version pairs used to test the update inspection (see tests/corpus/README.md).
// The plugin files are other people's work, so they are never committed: pairs.json keeps the pair, the
// download addresses and the SHA-256 of every file; this script downloads them into tests/corpus/.cache/.
//
//   node tools/corpus.mjs --check            download everything (once), verify every SHA-256, exit 1 on a mismatch
//   node tools/corpus.mjs --pick <id> <repo> [--before <tag> --after <tag>] [--hand "note"]
//                                            add a pair (the two newest release tags unless told) and pin its hashes
//   node tools/corpus.mjs --list             one line per pair
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const CORPUS_DIR = join(here, '..', 'tests', 'corpus');
export const PAIRS = join(CORPUS_DIR, 'pairs.json');
export const CACHE = join(CORPUS_DIR, '.cache');

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');
const fileName = (pair, side, kind) => `${pair.id}@${pair[side].tag.replace(/[^\w.-]/g, '_')}.${kind === 'main' ? 'js' : 'json'}`;

async function download(url) {
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return Buffer.from(await res.arrayBuffer());
}

/** Local path of one file of a pair, downloading it on first use. */
export async function ensureFile(pair, side, kind) {
  const spec = pair[side][kind];
  const path = join(CACHE, fileName(pair, side, kind));
  if (existsSync(path)) return path;
  mkdirSync(CACHE, { recursive: true });
  const buf = await download(spec.url);
  if (sha256(buf) !== spec.sha256) throw new Error(`SHA-256 differs for ${spec.url}`);
  writeFileSync(path, buf);
  return path;
}

export const loadPairs = () => JSON.parse(readFileSync(PAIRS, 'utf8'));

function semverKey(tag) {
  const m = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(tag);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

function releaseTags(repo) {
  const out = execFileSync('git', ['ls-remote', '--tags', '--refs', `https://github.com/${repo}.git`], { encoding: 'utf8' });
  const tags = out.split('\n').map((l) => l.split('refs/tags/')[1]).filter(Boolean).filter((t) => semverKey(t));
  return tags.sort((a, b) => {
    const x = semverKey(a), y = semverKey(b);
    for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return y[i] - x[i];
    return 0;
  });
}

async function pin(repo, tag) {
  const base = `https://github.com/${repo}/releases/download/${encodeURIComponent(tag)}`;
  const out = { tag };
  for (const [kind, name] of [['main', 'main.js'], ['manifest', 'manifest.json']]) {
    const buf = await download(`${base}/${name}`);
    out[kind] = { url: `${base}/${name}`, sha256: sha256(buf), bytes: buf.length };
  }
  return out;
}

const args = process.argv.slice(2);
const flag = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);

if (import.meta.url === `file://${process.argv[1]}`) {
  if (args.includes('--check')) {
    const { pairs } = loadPairs();
    let bad = 0, files = 0;
    for (const p of pairs) for (const side of ['before', 'after']) for (const kind of ['main', 'manifest']) {
      try { await ensureFile(p, side, kind); files++; } catch (e) { bad++; console.error(`FAIL ${p.id} ${side} ${kind}: ${e.message}`); }
    }
    console.log(`${files} files verified, ${bad} failed (${pairs.length} pairs)`);
    process.exit(bad ? 1 : 0);
  } else if (args.includes('--list')) {
    for (const p of loadPairs().pairs) console.log(`${p.id} ${p.before.tag} -> ${p.after.tag} [${p.group}]`);
  } else if (args.includes('--pick')) {
    const [id, repo] = args.slice(args.indexOf('--pick') + 1);
    const tags = flag('--after') ? [flag('--after'), flag('--before')] : releaseTags(repo).slice(0, 2);
    if (tags.length < 2 || !tags[0] || !tags[1]) throw new Error(`Need two release tags for ${repo}`);
    const [after, before] = tags;
    const pair = { id, repo, group: flag('--hand') ? 'hand' : 'auto', note: flag('--hand') ?? '', before: await pin(repo, before), after: await pin(repo, after), expected: null };
    const data = existsSync(PAIRS) ? loadPairs() : { pairs: [] };
    data.pairs = data.pairs.filter((p) => !(p.id === id && p.before.tag === before && p.after.tag === after));
    data.pairs.push(pair);
    writeFileSync(PAIRS, JSON.stringify(data, null, 2) + '\n');
    console.log(`${id}: ${before} -> ${after} (${pair.after.main.bytes} bytes)`);
  } else {
    console.log('Usage: --check | --list | --pick <id> <repo> [--before <tag> --after <tag>] [--hand "note"]');
  }
}
