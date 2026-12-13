// The weekly summary: which installed plugins changed version in the last 7 days. Pure: the plugin
// reads the installed list and the clock and passes them in. The log is kept by Update Radar itself
// (it compares the installed versions at each start and check), so it works without any other setting.
import type { InstalledPlugin } from './check.ts';

const DAY_MS = 86_400_000;
export const WINDOW_DAYS = 7;
/** Entries older than this are dropped; the log never holds more than MAX_ENTRIES. */
const KEEP_DAYS = 60;
const MAX_ENTRIES = 300;

export interface VersionChange {
  id: string;
  name: string;
  /** The version before; null when the plugin was installed. */
  from: string | null;
  to: string;
  at: number;
}

export interface VersionState {
  /** Plugin id -> the version seen last time. Empty before the first run, which only sets the baseline. */
  versions: Record<string, string>;
  log: VersionChange[];
}

export function parseState(raw: unknown, now: number): VersionState {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const versions: Record<string, string> = {};
  if (o.versions && typeof o.versions === 'object') {
    for (const [id, v] of Object.entries(o.versions as Record<string, unknown>)) if (typeof v === 'string') versions[id] = v;
  }
  const log: VersionChange[] = [];
  if (Array.isArray(o.log)) {
    for (const e of o.log as unknown[]) {
      const c = e as Partial<VersionChange> | null;
      if (c && typeof c.id === 'string' && typeof c.name === 'string' && typeof c.to === 'string' && typeof c.at === 'number' && (c.from === null || typeof c.from === 'string')) {
        if (now - c.at <= KEEP_DAYS * DAY_MS) log.push({ id: c.id, name: c.name, from: c.from, to: c.to, at: c.at });
      }
    }
  }
  return { versions, log: log.slice(-MAX_ENTRIES) };
}

/**
 * Compares the installed plugins with the versions seen last time. The first run (no versions yet)
 * records the baseline and logs nothing, so a fresh install never reports the whole vault as new.
 * Returns the same object when nothing changed.
 */
export function observe(state: VersionState, installed: readonly InstalledPlugin[], now: number): VersionState {
  const first = Object.keys(state.versions).length === 0;
  const versions: Record<string, string> = {};
  const added: VersionChange[] = [];
  for (const p of installed) {
    if (!p.version) continue;
    versions[p.id] = p.version;
    if (first) continue;
    const before = state.versions[p.id];
    if (before === p.version) continue;
    added.push({ id: p.id, name: p.name, from: before ?? null, to: p.version, at: now });
  }
  const same = added.length === 0 && Object.keys(versions).length === Object.keys(state.versions).length && Object.keys(versions).every((id) => state.versions[id] === versions[id]);
  if (same) return state;
  return { versions, log: [...state.log, ...added].filter((c) => now - c.at <= KEEP_DAYS * DAY_MS).slice(-MAX_ENTRIES) };
}

/**
 * One line per plugin that changed in the window: from the version it had at the start to the one it
 * has now. A plugin that went up and came back is left out. Sorted by name.
 */
export function recentChanges(log: readonly VersionChange[], now: number, days = WINDOW_DAYS): VersionChange[] {
  const byId = new Map<string, VersionChange>();
  for (const c of [...log].sort((a, b) => a.at - b.at)) {
    if (now - c.at > days * DAY_MS || c.at > now) continue;
    const first = byId.get(c.id);
    byId.set(c.id, first ? { ...c, from: first.from } : c);
  }
  return [...byId.values()].filter((c) => c.from !== c.to).sort((a, b) => a.name.localeCompare(b.name));
}

/** ISO 8601 week, like `2026-W50`. Uses the local calendar day. */
export function weekKey(date: Date): string {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const year = d.getUTCFullYear();
  const week = Math.ceil(((d.getTime() - Date.UTC(year, 0, 1)) / DAY_MS + 1) / 7);
  return `${year}-W${String(week).padStart(2, '0')}`;
}

export const marker = (key: string): string => `<!-- update-radar-week:${key} -->`;

export interface DigestText {
  heading: string;
  /** "Plugins that changed in the last 7 days: 4". */
  summary: string;
  /** Label for a plugin installed in the window, e.g. "new". */
  added: string;
}

/** A name safe to put in a list: no links, no embeds, no line breaks. */
function plain(name: string): string {
  return name.replace(/[\r\n]+/g, ' ').replace(/[[\]|]/g, ' ').replace(/\s+/g, ' ').trim();
}

/** The Markdown block for the daily note. `key` makes it findable, so it is never written twice. */
export function renderDigest(changes: readonly VersionChange[], key: string, text: DigestText): string {
  const lines = changes.map((c) => (c.from === null ? `- **${plain(c.name)}** ${c.to} (${text.added})` : `- **${plain(c.name)}** ${c.from} → ${c.to}`));
  return [`## ${text.heading}`, marker(key), '', text.summary, '', ...lines, ''].join('\n');
}

export interface Release {
  id: string;
  name: string;
  /** When the directory says the plugin published its latest release. */
  at: number;
}

/**
 * Installed plugins whose latest release is from the last `days` days, by the directory's own dates. This is
 * the fallback for a week in which no version changed in this vault (or before Update Radar has seen one):
 * it needs no history. Sorted by name; a date in the future is ignored.
 */
export function recentReleases(installed: readonly InstalledPlugin[], updated: ReadonlyMap<string, number>, now: number, days = WINDOW_DAYS): Release[] {
  const out: Release[] = [];
  for (const p of installed) {
    const at = updated.get(p.id);
    if (at === undefined || !Number.isFinite(at) || at > now || now - at > days * DAY_MS) continue;
    out.push({ id: p.id, name: p.name, at });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

export interface ReleaseText {
  heading: string;
  /** "Plugins with a new release in the last 7 days: 4". */
  summary: string;
  /** "released 2026-12-10". */
  released: (date: string) => string;
}

/** `2026-12-10`, on the local calendar. */
export function isoDay(ms: number): string {
  const d = new Date(ms);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

/** The same block as `renderDigest`, from directory release dates. */
export function renderReleases(releases: readonly Release[], key: string, text: ReleaseText): string {
  const lines = releases.map((r) => `- **${plain(r.name)}** (${text.released(isoDay(r.at))})`);
  return [`## ${text.heading}`, marker(key), '', text.summary, '', ...lines, ''].join('\n');
}

/** Appends the block to a note unless that week's block is already there. Returns the same text when it is. */
export function appendDigest(note: string, block: string, key: string): string {
  if (note.includes(marker(key))) return note;
  const body = note.replace(/\s+$/, '');
  return `${body}${body ? '\n\n' : ''}${block}`;
}

/** Path of the daily note: the folder from the core plugin's settings plus the formatted file name. */
export function dailyNotePath(folder: string | undefined, formatted: string): string {
  const dir = (folder ?? '').trim().replace(/^\/+|\/+$/g, '');
  const name = formatted.endsWith('.md') ? formatted : `${formatted}.md`;
  return dir ? `${dir}/${name}` : name;
}
