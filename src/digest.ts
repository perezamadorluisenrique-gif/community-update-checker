// The weekly summary for the daily note. Pure logic, no `obsidian` import: the
// note is found and written in `main.ts`. A plugin "changed" when the directory
// says it published a release in the last seven days.
import type { PluginReport } from './report.ts';
import { t } from './i18n.ts';

const DAY = 24 * 60 * 60 * 1000;
export const WEEK_MS = 7 * DAY;
/** More lines than this get cut with "and N more". */
export const MAX_LINES = 15;

export interface DigestEntry {
  name: string;
  releasedAt: number;
  /** The version waiting to be installed, when there is one. */
  available: string;
}

/** True when a summary was never written, or the last one is a week old or more (also when the clock went backwards). */
export function digestDue(last: number, now: number): boolean {
  return !Number.isFinite(last) || last <= 0 || now - last >= WEEK_MS || last > now;
}

/** Installed plugins with a release in the last seven days, newest first. */
export function weeklyChanges(reports: readonly PluginReport[], updated: ReadonlyMap<string, number>, now: number): DigestEntry[] {
  const out: DigestEntry[] = [];
  for (const r of reports) {
    const at = updated.get(r.plugin.id);
    if (at === undefined || !Number.isFinite(at) || now - at > WEEK_MS || at > now + DAY) continue;
    out.push({ name: r.plugin.name, releasedAt: at, available: r.update?.state === 'update' ? r.update.available : '' });
  }
  return out.sort((a, b) => b.releasedAt - a.releasedAt || a.name.localeCompare(b.name));
}

/** `2026-12-13`, in the user's time zone. */
export function isoDay(ms: number): string {
  const d = new Date(ms);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

/** The Markdown block appended to the note; null when no plugin changed (nothing is written then). */
export function buildDigest(entries: readonly DigestEntry[], waiting: number, now: number): string | null {
  if (!entries.length) return null;
  const lines = [`## ${t('digest.heading')}`, '', t('digest.summary', { count: entries.length, since: isoDay(now - WEEK_MS) }), ''];
  for (const e of entries.slice(0, MAX_LINES)) {
    const date = isoDay(e.releasedAt);
    lines.push(e.available ? t('digest.lineReady', { name: e.name, date, version: e.available }) : t('digest.line', { name: e.name, date }));
  }
  if (entries.length > MAX_LINES) lines.push(t('digest.more', { count: entries.length - MAX_LINES }));
  if (waiting > 0) lines.push('', t('digest.waiting', { count: waiting }));
  return lines.join('\n');
}

/** Adds the block at the end of the note's text, after a blank line; the text before it is never touched. */
export function appendBlock(text: string, block: string): string {
  const base = text.length === 0 || text.endsWith('\n') ? text : `${text}\n`;
  return `${base}${base.length ? '\n' : ''}${block}\n`;
}

/** The core Daily notes options as Obsidian keeps them; every field may be missing. */
export interface DailyOptions {
  folder?: unknown;
  format?: unknown;
}

/** Vault path of today's daily note from the core plugin's options, given a date formatter (moment's `format`). */
export function dailyNotePath(options: DailyOptions, formatDate: (format: string) => string): string {
  const format = typeof options.format === 'string' && options.format.trim() ? options.format.trim() : 'YYYY-MM-DD';
  const folder = typeof options.folder === 'string' ? options.folder.trim().replace(/^\/+|\/+$/g, '') : '';
  const name = formatDate(format).replace(/^\/+/, '');
  return `${folder ? `${folder}/` : ''}${name}.md`;
}
