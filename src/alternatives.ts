// "Active alternatives": for a plugin that has not been released in a long time
// (or was removed), up to three plugins of the directory that do the same job and
// are still maintained. Everything is computed from files Update Radar already
// downloads (`community-plugins.json`, `community-plugin-stats.json`), so it adds
// no request. The list is neutral: any author, ordered by how alike the plugins
// are and by downloads; it is a hint to look, never a verdict.

export interface Candidate {
  id: string;
  name: string;
  description: string;
}

/** What is kept of an alternative between runs. */
export interface Alternative {
  id: string;
  name: string;
}

export interface DirectoryStat {
  downloads: number;
  /** Ms timestamp of the last release. */
  updated: number;
}

export const ACTIVE_DAYS = 365;
/** Plugins with fewer downloads than this are not suggested: too little to judge by. */
export const MIN_DOWNLOADS = 500;
export const MAX_ALTERNATIVES = 3;
/** Shared words must reach this share of the target's own weight, or nothing is suggested. */
const MIN_SHARE = 0.5;
const DAY_MS = 86_400_000;

const STOP = new Set(
  ('a an and are as at be by can for from in into is it its of on or that the this to with your you obsidian plugin plugins note notes vault file files ' +
    'add adds allow allows using use simple easily easy not has have been manually reviewed staff more also').split(' '),
);

/** Directory descriptions carry this suffix on unreviewed plugins; it says nothing about the plugin. */
const REVIEW_SUFFIX = /\s*-\s*This plugin has not been manually reviewed by Obsidian staff\.?\s*$/i;

export function tokens(text: string): string[] {
  return text
    .replace(REVIEW_SUFFIX, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/[\s-]+/)
    .filter((w) => w.length > 2 && !STOP.has(w))
    .map((w) => w.replace(/(ies)$/, 'y').replace(/([^s])s$/, '$1'));
}

/** Word sets and document frequencies of the whole directory. Build once per refresh. */
export interface Index {
  docs: Set<string>[];
  df: Map<string, number>;
}

export function buildIndex(pool: readonly Candidate[]): Index {
  const df = new Map<string, number>();
  const docs = pool.map((p) => {
    const set = new Set(tokens(`${p.name} ${p.name} ${p.description}`));
    for (const w of set) df.set(w, (df.get(w) ?? 0) + 1);
    return set;
  });
  return { docs, df };
}

export interface FindOptions {
  now: number;
  /** Ids to leave out: installed plugins, removed plugins. */
  exclude?: ReadonlySet<string>;
  limit?: number;
}

/**
 * Up to `limit` active plugins that share the target's words, best first. `pool` and `index`
 * describe the same directory; `stats` gives downloads and last release per id.
 */
export function findAlternatives(
  target: Candidate,
  pool: readonly Candidate[],
  index: Index,
  stats: ReadonlyMap<string, DirectoryStat>,
  opts: FindOptions,
): Alternative[] {
  const n = pool.length;
  const mine = new Set(tokens(`${target.name} ${target.name} ${target.description}`));
  const weight = (w: string) => Math.log(n / (index.df.get(w) ?? 1));
  let own = 0;
  for (const w of mine) own += weight(w);
  if (own <= 0) return [];
  const scored: { alt: Alternative; score: number }[] = [];
  pool.forEach((p, i) => {
    if (p.id === target.id || opts.exclude?.has(p.id)) return;
    const st = stats.get(p.id);
    if (!st || st.downloads < MIN_DOWNLOADS || opts.now - st.updated > ACTIVE_DAYS * DAY_MS) return;
    let shared = 0;
    for (const w of mine) if (index.docs[i].has(w)) shared += weight(w);
    if (shared / own < MIN_SHARE) return;
    scored.push({ alt: { id: p.id, name: p.name }, score: (shared / Math.sqrt(index.docs[i].size + 1)) * (1 + 0.12 * Math.log10(1 + st.downloads)) });
  });
  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, opts.limit ?? MAX_ALTERNATIVES)
    .map((s) => s.alt);
}
