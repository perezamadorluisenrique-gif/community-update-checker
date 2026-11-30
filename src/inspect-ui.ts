// What the update view says about an inspection (see inspect.ts). Pure: the texts come from the
// locale files, the view only draws the lines. Hints, not verdicts: nothing here says a plugin is safe.
import { CAPABILITIES } from './inspect.ts';
import type { Capability, Comparison } from './inspect.ts';
import { t } from './i18n.ts';

/** Where the inspection of one update stands. */
export type InspectionState = { kind: 'pending' } | { kind: 'failed' } | { kind: 'done'; result: Comparison };

const capText = (c: Capability): string => t(`cap.${c}` as const);

/** One line per capability the update gains, for the row and the confirmation. */
export function gainedLines(c: Comparison): string[] {
  return c.gained.map((cap) => {
    const what = cap === 'network' && c.newHosts.length ? `${capText(cap)}: ${c.newHosts.join(', ')}` : capText(cap);
    return t('view.inspectGained', { what });
  });
}

/** The lines of the closed "Inspection details" section. */
export function detailLines(c: Comparison): string[] {
  const out: string[] = [];
  if (c.newHosts.length) out.push(t('view.inspectHosts', { hosts: c.newHosts.join(', ') }));
  if (c.mentioned.length) out.push(t('view.inspectMentioned', { hosts: c.mentioned.join(', ') }));
  if (c.lost.length) out.push(t('view.inspectLost', { what: c.lost.map(capText).join('; ') }));
  for (const m of c.manifest) out.push(t('view.inspectManifest', { field: m.field, from: m.from, to: m.to }));
  if (c.sizeRatio >= 2 || (c.sizeRatio > 0 && c.sizeRatio <= 0.5)) out.push(t('view.inspectSize', { ratio: c.sizeRatio.toFixed(1) }));
  if (c.obfuscated) out.push(t('view.inspectObfuscated'));
  return out;
}

const isStrings = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string');
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Reads back the saved results; anything of the wrong shape is dropped, never thrown on. */
export function parseInspections(json: unknown): Map<string, Comparison> {
  const out = new Map<string, Comparison>();
  if (!isRecord(json)) return out;
  for (const [key, v] of Object.entries(json)) {
    if (!isRecord(v) || !isStrings(v.newHosts) || !isStrings(v.mentioned) || !Array.isArray(v.manifest)) continue;
    const known = (xs: unknown): xs is Capability[] => isStrings(xs) && xs.every((x) => (CAPABILITIES as readonly string[]).includes(x));
    if (!known(v.gained) || !known(v.lost) || typeof v.sizeRatio !== 'number' || typeof v.obfuscated !== 'boolean') continue;
    const manifest = (v.manifest as unknown[]).filter(isRecord).map((m) => ({ field: String(m.field), from: String(m.from), to: String(m.to) }));
    out.set(key, { gained: v.gained, lost: v.lost, newHosts: v.newHosts, mentioned: v.mentioned, manifest: manifest as Comparison['manifest'], sizeRatio: v.sizeRatio, obfuscated: v.obfuscated });
  }
  return out;
}
