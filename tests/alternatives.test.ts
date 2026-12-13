import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ACTIVE_DAYS, MAX_ALTERNATIVES, MIN_DOWNLOADS, buildIndex, findAlternatives, tokens } from '../src/alternatives.ts';
import type { Candidate, DirectoryStat } from '../src/alternatives.ts';
import { parseCandidates, parseStats } from '../src/sources.ts';

// A cut of the real directory (the 1,300 most downloaded plugins plus the ones the cases need), as of 2026-12-13.
const sample = JSON.parse(readFileSync(new URL('./fixtures/directory-sample.json', import.meta.url), 'utf8')) as { asOf: string; plugins: [string, string, string, number, number][] };
const pool: Candidate[] = sample.plugins.map(([id, name, description]) => ({ id, name, description }));
const stats = new Map<string, DirectoryStat>(sample.plugins.map(([id, , , downloads, updated]) => [id, { downloads, updated }]));
const now = Date.parse(sample.asOf);
const index = buildIndex(pool);
const alts = (id: string, exclude?: ReadonlySet<string>) => {
  const target = pool.find((p) => p.id === id);
  assert.ok(target, `${id} is in the sample`);
  return findAlternatives(target, pool, index, stats, { now, exclude }).map((a) => a.id);
};

// 25 plugins, expected result in order. Our own successors appear only where the words fit; the rest are other authors'.
const CASES: [string, string[]][] = [
  ['obsidian-excel-to-markdown-table', ['spreadsheet-to-table']],
  ['markdown-table-editor', ['spreadsheet-to-table']],
  ['obsidian-smart-typography', ['typography-as-you-type']],
  ['number-headings-obsidian', ['section-numbering']],
  ['obsidian-text-format', ['text-format']],
  ['calendar', ['daily-note-calendar', 'obsidian-day-planner', 'ics']],
  ['obsidian-advanced-slides', ['slides-extended', 'marp-slides']],
  ['obsidian-mind-map', ['gogoga-mindmap']],
  ['obsidian-banners', ['pexels-banner', 'pretty-properties', 'graph-banner']],
  ['obsidian-charts', ['bases-chart-views', 'advanced-multi-column', 'obsidget']],
  ['code-styler', ['codeblock-customizer']],
  ['obsidian-plugin-toc', ['automatic-table-of-contents', 'awesome-reader', 'insta-toc']],
  ['obsidian-citation-plugin', ['zotflow']],
  ['obsidian-style-settings', ['style-manager']],
  ['auto-note-mover', ['auto-mover']],
  ['obsidian-extract-pdf-highlights', ['obsidian-extract-pdf-annotations']],
  ['convert-url-to-iframe', ['obsidian-link-embed']],
  ['update-time-on-edit', ['frontmatter-date-manager']],
  ['obsidian-auto-link-title', ['better-paste']],
  ['excel', ['sheet-plus', 'spreadsheet-to-table']],
  // Nothing that clearly does the same job: show nothing rather than a guess.
  ['obsidian-kanban', []],
  ['remotely-save', []],
  ['periodic-notes', []],
  ['highlightr-plugin', []],
  ['obsidian-zotero-desktop-connector', []],
];

for (const [id, expected] of CASES) {
  test(`alternatives for ${id}`, () => {
    assert.deepEqual(alts(id), expected);
  });
}

test('the benchmark has 25 cases', () => assert.equal(CASES.length, 25));

test('lists are neutral: most suggestions come from other authors than the four successors', () => {
  const ours = new Set(['text-format', 'spreadsheet-to-table', 'typography-as-you-type', 'section-numbering']);
  const all = CASES.flatMap(([, e]) => e);
  assert.ok(all.filter((id) => !ours.has(id)).length > all.filter((id) => ours.has(id)).length);
});

test('never more than three, never the plugin itself, never an excluded one', () => {
  for (const p of pool.slice(0, 300)) {
    const got = alts(p.id);
    assert.ok(got.length <= MAX_ALTERNATIVES);
    assert.ok(!got.includes(p.id));
  }
  assert.deepEqual(alts('obsidian-excel-to-markdown-table', new Set(['spreadsheet-to-table'])), []);
});

const tiny = (updatedDaysAgo: number, downloads = 5000): { pool: Candidate[]; stats: Map<string, DirectoryStat> } => ({
  pool: [
    { id: 'old', name: 'Old Table Tool', description: 'Edit markdown tables with a spreadsheet grid.' },
    { id: 'new', name: 'New Table Tool', description: 'Edit markdown tables with a spreadsheet grid.' },
    { id: 'filler-a', name: 'Alpha', description: 'Draws birds.' },
    { id: 'filler-b', name: 'Beta', description: 'Counts words.' },
    { id: 'filler-c', name: 'Gamma', description: 'Makes tea.' },
  ],
  stats: new Map([
    ['old', { downloads: 90000, updated: now - 900 * 86_400_000 }],
    ['new', { downloads, updated: now - updatedDaysAgo * 86_400_000 }],
    ['filler-a', { downloads: 9000, updated: now }],
    ['filler-b', { downloads: 9000, updated: now }],
    ['filler-c', { downloads: 9000, updated: now }],
  ]),
});
const run = (t: ReturnType<typeof tiny>) => findAlternatives(t.pool[0], t.pool, buildIndex(t.pool), t.stats, { now }).map((a) => a.id);

test('a plugin released within the last year counts as active; one a day older does not', () => {
  assert.deepEqual(run(tiny(ACTIVE_DAYS)), ['new']);
  assert.deepEqual(run(tiny(ACTIVE_DAYS + 1)), []);
});

test('a plugin with too few downloads is not suggested', () => {
  assert.deepEqual(run(tiny(10, MIN_DOWNLOADS)), ['new']);
  assert.deepEqual(run(tiny(10, MIN_DOWNLOADS - 1)), []);
});

test('a plugin the directory has no numbers for is not suggested', () => {
  const t = tiny(10);
  t.stats.delete('new');
  assert.deepEqual(run(t), []);
});

test('the "not manually reviewed" suffix is ignored when comparing', () => {
  assert.deepEqual(tokens('Draws birds. - This plugin has not been manually reviewed by Obsidian staff.'), ['draw', 'bird']);
});

test('parseCandidates and parseStats keep what they understand and drop the rest', () => {
  assert.deepEqual(parseCandidates([{ id: 'a', name: 'A', description: 'd' }, { id: '' }, 'x', { id: 'b' }]), [
    { id: 'a', name: 'A', description: 'd' },
    { id: 'b', name: 'b', description: '' },
  ]);
  assert.deepEqual(parseCandidates({}), []);
  const s = parseStats({ a: { downloads: 5, updated: 7, '1.0.0': 3 }, b: 'x', c: { downloads: 'many' } });
  assert.deepEqual([...s], [['a', { downloads: 5, updated: 7 }], ['c', { downloads: 0, updated: 0 }]]);
  assert.equal(parseStats(null).size, 0);
});
