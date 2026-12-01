// What each installed plugin can do, and since when. Pure: the plugin reads the files and the clock and
// passes them in. Read from the plugin's own main.js as text (see inspect.ts): hints, not verdicts.
import { CAPABILITIES, inspectSteps } from './inspect.ts';
import type { Capability } from './inspect.ts';

/** When a capability was first seen. `baseline`: it was already there at the first scan, so "since" means "at least since". */
export interface Since {
  version: string;
  date: number;
  baseline?: boolean;
}

export interface Change {
  /** The version that was installed. */
  version: string;
  date: number;
  gained: Capability[];
  lost: Capability[];
}

export interface CapabilityRecord {
  /** The installed version that was read. */
  version: string;
  /** Size of that main.js in bytes: a different size means the files changed and are read again. */
  bytes: number;
  capabilities: Capability[];
  since: Partial<Record<Capability, Since>>;
  /** The changes seen between installed versions, newest first; at most MAX_CHANGES. */
  changes: Change[];
  checkedAt: number;
}

export type CapabilityHistory = Record<string, CapabilityRecord>;

export const MAX_CHANGES = 10;

/**
 * The record after reading `version` of a plugin. The first read of a plugin is its baseline: each
 * capability is dated "at least since" that version. Later, a capability that appears is dated with the
 * version that brought it, one that stays keeps its date, one that goes is dropped and logged.
 */
export function record(previous: CapabilityRecord | undefined, version: string, bytes: number, capabilities: readonly Capability[], now: number): CapabilityRecord {
  const caps = CAPABILITIES.filter((c) => capabilities.includes(c));
  const since: Partial<Record<Capability, Since>> = {};
  if (!previous) {
    for (const c of caps) since[c] = { version, date: now, baseline: true };
    return { version, bytes, capabilities: caps, since, changes: [], checkedAt: now };
  }
  const gained = caps.filter((c) => !previous.capabilities.includes(c));
  const lost = previous.capabilities.filter((c) => !caps.includes(c));
  for (const c of caps) since[c] = previous.since[c] ?? { version, date: now };
  const changes = gained.length || lost.length ? [{ version, date: now, gained, lost }, ...previous.changes].slice(0, MAX_CHANGES) : previous.changes;
  return { version, bytes, capabilities: caps, since, changes, checkedAt: now };
}

/** True when the installed files are not the ones last read. */
export const needsScan = (r: CapabilityRecord | undefined, version: string, bytes: number): boolean => !r || r.version !== version || r.bytes !== bytes;

// ---------------------------------------------------------------------------------------------------------
// Background scan

export interface ScanHost {
  /** The installed main.js of a plugin, or null when it cannot be read. */
  read(id: string): Promise<string | null>;
  /** Milliseconds, for the slice budget. */
  now(): number;
  /** Gives the interface a turn (a timeout in Obsidian). */
  pause(): Promise<void>;
  /** False once the plugin is unloaded or the scan is no longer wanted: the scan stops between steps. */
  alive(): boolean;
}

/** Work is done in steps of at most one inspection stage; after this much work in a row the scan pauses. */
export const SLICE_MS = 12;

/**
 * Reads the given plugins one stage at a time, pausing whenever a slice has run SLICE_MS, so a scan of
 * many plugins never holds the interface for long. Calls `done` with each plugin's capabilities.
 * A plugin that cannot be read is skipped. Returns how many were read.
 */
export async function scan(ids: readonly string[], host: ScanHost, done: (id: string, capabilities: Capability[], bytes: number) => void): Promise<number> {
  let read = 0;
  let start = host.now();
  const maybePause = async () => {
    if (host.now() - start >= SLICE_MS) {
      await host.pause();
      start = host.now();
    }
  };
  for (const id of ids) {
    if (!host.alive()) break;
    const main = await host.read(id);
    if (main === null) continue;
    const steps = inspectSteps(main);
    for (;;) {
      const r = steps.next();
      if (!host.alive()) return read;
      if (r.done) {
        done(id, r.value.capabilities, r.value.bytes);
        read++;
      }
      await maybePause();
      if (r.done) break;
    }
  }
  return read;
}

// ---------------------------------------------------------------------------------------------------------
// Reading back and showing

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isCap = (v: unknown): v is Capability => typeof v === 'string' && (CAPABILITIES as readonly string[]).includes(v);
const caps = (v: unknown): Capability[] => (Array.isArray(v) ? CAPABILITIES.filter((c) => v.includes(c)) : []);

/** Reads back the saved history; entries of the wrong shape are dropped, never thrown on. */
export function parseHistory(json: unknown): CapabilityHistory {
  const out: CapabilityHistory = {};
  if (!isRecord(json)) return out;
  for (const [id, v] of Object.entries(json)) {
    if (!isRecord(v) || typeof v.version !== 'string' || typeof v.bytes !== 'number' || typeof v.checkedAt !== 'number') continue;
    const since: Partial<Record<Capability, Since>> = {};
    if (isRecord(v.since)) {
      for (const [c, s] of Object.entries(v.since)) {
        if (isCap(c) && isRecord(s) && typeof s.version === 'string' && typeof s.date === 'number') since[c] = s.baseline === true ? { version: s.version, date: s.date, baseline: true } : { version: s.version, date: s.date };
      }
    }
    const changes = Array.isArray(v.changes)
      ? v.changes.filter(isRecord).filter((c) => typeof c.version === 'string' && typeof c.date === 'number').map((c) => ({ version: c.version as string, date: c.date as number, gained: caps(c.gained), lost: caps(c.lost) })).slice(0, MAX_CHANGES)
      : [];
    out[id] = { version: v.version, bytes: v.bytes, capabilities: caps(v.capabilities), since, changes, checkedAt: v.checkedAt };
  }
  return out;
}

/** History entries of plugins that are no longer installed are dropped. */
export function prune(history: CapabilityHistory, installed: readonly string[]): CapabilityHistory {
  const keep = new Set(installed);
  const out: CapabilityHistory = {};
  for (const [id, r] of Object.entries(history)) if (keep.has(id)) out[id] = r;
  return out;
}

export interface Row {
  id: string;
  name: string;
  version: string;
  capabilities: Capability[];
  since: Partial<Record<Capability, Since>>;
  /** Not read yet. */
  pending: boolean;
}

/** The rows of the view: every installed plugin, filtered to one capability (or "none"), sorted by name. */
export function rows(installed: readonly { id: string; name: string; version: string }[], history: CapabilityHistory, filter: Capability | 'all' | 'none'): Row[] {
  const out: Row[] = [];
  for (const p of installed) {
    const r = history[p.id];
    const pending = !r || r.version !== p.version;
    const capabilities = pending ? [] : r.capabilities;
    if (filter === 'none' ? pending || capabilities.length > 0 : filter !== 'all' && !capabilities.includes(filter)) continue;
    out.push({ id: p.id, name: p.name, version: p.version, capabilities, since: pending ? {} : r.since, pending });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}

/** How many plugins have each capability. */
export function counts(list: readonly Row[]): Record<Capability, number> {
  const out = {} as Record<Capability, number>;
  for (const c of CAPABILITIES) out[c] = 0;
  for (const r of list) for (const c of r.capabilities) out[c]++;
  return out;
}

/** Texts the note needs, from the locale files (passed in so this stays pure). */
export interface NoteText {
  title: string;
  intro: string;
  plugin: string;
  version: string;
  can: string;
  nothing: string;
  pending: string;
  label(c: Capability): string;
  since(s: Since): string;
}

const cell = (s: string) => s.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');

/** The Markdown note "Save as note" writes: a table, one row per plugin. */
export function toMarkdown(list: readonly Row[], text: NoteText, date: string): string {
  const lines = [`# ${text.title}`, '', `${text.intro} (${date})`, '', `| ${text.plugin} | ${text.version} | ${text.can} |`, '| --- | --- | --- |'];
  for (const r of list) {
    const can = r.pending ? text.pending : r.capabilities.length ? r.capabilities.map((c) => `${text.label(c)} (${r.since[c] ? text.since(r.since[c]) : ''})`).join('; ') : text.nothing;
    lines.push(`| ${cell(r.name)} | ${cell(r.version)} | ${cell(can)} |`);
  }
  return `${lines.join('\n')}\n`;
}
