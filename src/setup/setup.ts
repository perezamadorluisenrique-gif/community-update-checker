// "One setup for all your vaults": compares the configuration folder of two vaults, copies the
// parts the user picked and can undo it. Pure logic over `SetupFiles` (paths relative to each
// vault's configuration folder), so the tests run it on memory and the plugin on disk.
import { isObject, isSecretValue, withoutSecrets, withoutMoments } from './secrets.ts';
import type { Json, JsonObject } from './secrets.ts';
import { compareVersions } from '../version.ts';

export interface SetupFiles {
  /** Null when there is no such file. */
  read(rel: string): Promise<Uint8Array | null>;
  /** Creates the folders it needs. */
  write(rel: string, data: Uint8Array): Promise<void>;
  /** Removes a file; nothing happens when it is not there. */
  remove(rel: string): Promise<void>;
  /** Removes a folder with everything in it. */
  removeFolder(rel: string): Promise<void>;
  /** Names in a folder, or null when there is no such folder. */
  list(rel: string): Promise<{ files: string[]; folders: string[] } | null>;
  /** True when the folder is a link to somewhere else: writing there would change that other place. */
  isLink(rel: string): Promise<boolean>;
}

export type Section = 'plugins' | 'hotkeys' | 'appearance' | 'editor';
export const SECTIONS: readonly Section[] = ['plugins', 'hotkeys', 'appearance', 'editor'];

export const SETUP_DIR = 'update-radar-setup';
const RECORD = 'copy.json';
export const KEPT_COPIES = 3;
const ENABLED = 'community-plugins.json';
const PROGRAM = ['main.js', 'styles.css', 'manifest.json'] as const;
const MAX_CHANGES = 40;

/** These two do the copying: their settings (waits, copies, licence) belong to each vault. */
export const OWN_IDS: readonly string[] = ['update-radar', 'update-radar-pro'];

/** Core settings about places in one vault, or about what syncs or publishes it. Never copied. */
const VAULT_APP_KEYS = new Set(['attachmentFolderPath', 'newFileFolderPath', 'newFileLocation', 'userIgnoreFilters']);
const VAULT_CORE_PLUGINS = new Set(['sync', 'publish']);

/** Plugins that send a vault somewhere: with the settings of another vault they could mix the two. */
const SYNC_IDS = new Set([
  'obsidian-livesync', 'remotely-save', 'remotely-sync', 'obsidian-git', 'fast-note-sync', 'github-gitless-sync', 'vault-sync', 'vault-sync-rest', 'syncthing-integration', 'obsidian-syncthing-integration',
  'cloud-storage', 'notes-wifi-sync', 'relay', 'system3-relay', 'self-hosted-livesync', 'obsidian-s3-sync', 'settings-profiles', 'config-sync', 'plugin-sync', 'note-sync', 'digitalgarden', 'webpage-html-export', 'peerdraft', 'screengarden-obsidian',
]);
export function syncsTheVault(p: { id: string; name: string; description: string }): boolean {
  if (SYNC_IDS.has(p.id)) return true;
  const text = `${p.id.replace(/-/g, ' ')} ${p.name} ${p.description}`.toLowerCase();
  return /\b(?:sync\w*|back ?ups?|webdav|publish\w*|collaborat\w*)\b/.test(text) && /\b(?:vaults?|notes?|devices?|github|gitlab|git|server|cloud|drive|dropbox|onedrive|s3|webdav)\b/.test(text);
}

/** One thing that is different, for the preview. `null` = not there. Never holds a password. */
export interface Change {
  name: string;
  from: string | null;
  to: string | null;
}

interface FileOp {
  rel: string;
  /** What the target had when it was compared. */
  before: Uint8Array | null;
  after: Uint8Array;
}

export type ProgramState = 'same' | 'new' | 'update' | 'newerHere' | 'linked';

export interface PluginItem {
  id: string;
  name: string;
  program: ProgramState;
  /** Version in the source vault. */
  version: string;
  /** Version in the target vault, '' when it is not installed there. */
  current: string;
  /** What happens to its on/off switch: null = nothing. */
  turn: 'on' | 'off' | null;
  settings: Change[];
  /** How many settings differ in total (`settings` is cut to a readable number). */
  settingsCount: number;
  /** Names of the passwords, keys and vault ids that are left out. */
  left: string[];
  /** Those of `left` the target has no value for. */
  empty: string[];
  /** It syncs or publishes the vault: its settings are only copied when the user says so. */
  syncs: boolean;
  /** Folders and notes its settings name that exist in the source vault and not in the target. */
  missing: string[];
  /** Its settings are a list of the other vault's notes rather than settings. */
  aboutNotes: boolean;
  programOps: FileOp[];
  settingsOps: FileOp[];
}

export interface Plan {
  plugins: PluginItem[];
  hotkeys: { changes: Change[]; ops: FileOp[]; kept: number; clashes: string[] };
  appearance: { changes: Change[]; ops: FileOp[] };
  editor: { changes: Change[]; ops: FileOp[] };
  /** Names of plugins only the target has. They stay. */
  onlyHere: string[];
  /** The enabled list of the target, as it was. */
  enabledBefore: string[];
}

export interface PluginChoice {
  plugin: boolean;
  settings: boolean;
}

export interface Selection {
  sections: ReadonlySet<Section>;
  plugins: ReadonlyMap<string, PluginChoice>;
}

const decoder = new TextDecoder();
const encoder = new TextEncoder();
const text = (b: Uint8Array): string => decoder.decode(b);
const bytes = (v: Json): Uint8Array => encoder.encode(JSON.stringify(v, null, 2));

export function sameBytes(a: Uint8Array | null, b: Uint8Array | null): boolean {
  if (!a || !b) return a === b;
  return a.length === b.length && a.every((x, i) => x === b[i]);
}

/** `undefined` when there is no file, `null` when it is not readable JSON. */
async function readJson(files: SetupFiles, rel: string): Promise<{ raw: Uint8Array | null; json: Json | undefined }> {
  const raw = await files.read(rel);
  if (!raw) return { raw, json: undefined };
  try {
    return { raw, json: JSON.parse(text(raw)) as Json };
  } catch {
    return { raw, json: null };
  }
}

const canonical = (v: Json | undefined): string =>
  JSON.stringify(v, (_k, x: unknown) => {
    if (!isObject(x)) return x;
    const sorted: JsonObject = {};
    for (const k of Object.keys(x).sort()) sorted[k] = x[k];
    return sorted;
  }) ?? '';
const same = (a: Json | undefined, b: Json | undefined): boolean => canonical(a) === canonical(b);

function show(v: Json | undefined): string | null {
  if (v === undefined) return null;
  // What is shown never carries a password, not even one that only this vault has.
  const s = typeof v === 'string' ? (isSecretValue(v) ? '•••' : v) : JSON.stringify(withoutSecrets(v, undefined).value);
  const flat = s.replace(/\s+/g, ' ').trim();
  return flat.length > 60 ? `${flat.slice(0, 59)}…` : flat;
}

/** What differs between two values, one line per setting. */
export function changesOf(before: Json | undefined, after: Json | undefined, path: string[] = []): Change[] {
  if (same(before, after)) return [];
  if (isObject(after) && (isObject(before) || (before === undefined && path.length < 1))) {
    const old = isObject(before) ? before : {};
    const out: Change[] = [];
    for (const k of new Set([...Object.keys(after), ...Object.keys(old)])) {
      out.push(...changesOf(Object.prototype.hasOwnProperty.call(old, k) ? old[k] : undefined, Object.prototype.hasOwnProperty.call(after, k) ? after[k] : undefined, [...path, k]));
    }
    return out;
  }
  return [{ name: path.join(' › '), from: show(before), to: show(after) }];
}

export function safeSegment(name: string): boolean {
  return name !== '' && name !== '.' && name !== '..' && !/[\\/:*?"<>|]/.test(name) && ![...name].some((c) => c.charCodeAt(0) < 32) && name.length <= 200;
}
/** A path inside the configuration folder: no way up, no drive, no backslash. */
export const safeRel = (rel: string): boolean => rel.split('/').every(safeSegment);

interface Found {
  id: string;
  folder: string;
  name: string;
  version: string;
  description: string;
}

async function pluginsOf(files: SetupFiles): Promise<Map<string, Found>> {
  const out = new Map<string, Found>();
  const listing = await files.list('plugins');
  for (const folder of listing?.folders ?? []) {
    if (!safeSegment(folder)) continue;
    const { json } = await readJson(files, `plugins/${folder}/manifest.json`);
    if (!isObject(json) || typeof json.id !== 'string' || !safeSegment(json.id) || typeof json.version !== 'string') continue;
    // The folder named after the plugin wins over a second copy under another name.
    if (out.has(json.id) && folder !== json.id) continue;
    out.set(json.id, { id: json.id, folder, name: typeof json.name === 'string' && json.name ? json.name : json.id, version: json.version, description: typeof json.description === 'string' ? json.description : '' });
  }
  return out;
}

const strings = (v: Json | undefined): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

/** Does the vault have this note or folder? Path relative to the vault. */
export type HasPath = (rel: string) => Promise<boolean>;

const PATHS_CHECKED = 150;
const NOTES_ARE_DATA = 15;

/** Every text in the settings that could be a note or a folder, keys included. */
function pathLike(value: Json): string[] {
  const out = new Set<string>();
  const walk = (v: Json) => {
    if (typeof v === 'string') {
      const s = v.trim().replace(/^\/+|\/+$/g, '');
      if (s && s.length < 250 && !s.includes('\n') && !s.includes('://') && s.split('/').every(safeSegment)) out.add(s);
    } else if (Array.isArray(v)) v.forEach(walk);
    else if (isObject(v)) {
      for (const [k, x] of Object.entries(v)) {
        if (/[/]|\.md$/.test(k)) walk(k);
        walk(x);
      }
    }
  };
  walk(value);
  // Real paths first, so a plugin with hundreds of words in its settings does not use up the budget.
  return [...out].sort((a, b) => Number(/[/.]/.test(b)) - Number(/[/.]/.test(a))).slice(0, PATHS_CHECKED);
}

/** Merges `source` over `target` without the keys in `skip`; null when there is nothing sensible to merge. */
function merged(source: Json | undefined, target: Json | undefined, skip: ReadonlySet<string>): JsonObject | null {
  if (!isObject(source) || (target !== undefined && !isObject(target))) return null;
  const out: JsonObject = { ...target };
  for (const [k, v] of Object.entries(source)) if (!skip.has(k)) out[k] = v;
  return out;
}

const NONE: ReadonlySet<string> = new Set();

const combos = (v: Json | undefined): string[] =>
  Array.isArray(v)
    ? v.filter(isObject).map((h) => [...strings(h.modifiers).map((m) => m.toLowerCase()).sort(), typeof h.key === 'string' ? h.key.toLowerCase() : ''].join('+'))
    : [];
const comboText = (v: Json | undefined): string | null =>
  v === undefined ? null : Array.isArray(v) ? v.filter(isObject).map((h) => [...strings(h.modifiers), typeof h.key === 'string' ? h.key : ''].join('+')).join(', ') || '-' : '-';

async function planHotkeys(source: SetupFiles, target: SetupFiles): Promise<Plan['hotkeys']> {
  const rel = 'hotkeys.json';
  const [a, b] = [await readJson(source, rel), await readJson(target, rel)];
  const next = merged(a.json, b.json, NONE);
  if (!next || !isObject(a.json)) return { changes: [], ops: [], kept: 0, clashes: [] };
  const from = a.json;
  const old = isObject(b.json) ? b.json : {};
  const changes = Object.keys(from).filter((k) => !same(from[k], old[k])).map((k) => ({ name: k, from: comboText(old[k]), to: comboText(from[k]) }));
  const mine = Object.keys(old).filter((k) => !(k in from));
  const arriving = new Set(changes.map((c) => combos(from[c.name])).reduce((all, x) => all.concat(x), []));
  const clashes = mine.filter((k) => combos(old[k]).some((c) => arriving.has(c)));
  return { changes, kept: mine.length, clashes, ops: changes.length ? [{ rel, before: b.raw, after: bytes(next) }] : [] };
}

async function planJson(source: SetupFiles, target: SetupFiles, rel: string, skip: ReadonlySet<string>): Promise<{ changes: Change[]; ops: FileOp[] }> {
  const [a, b] = [await readJson(source, rel), await readJson(target, rel)];
  const next = merged(a.json, b.json, skip);
  if (!next) return { changes: [], ops: [] };
  const changes = changesOf(isObject(b.json) ? b.json : {}, next);
  return { changes, ops: changes.length ? [{ rel, before: b.raw, after: bytes(next) }] : [] };
}

async function planAppearance(source: SetupFiles, target: SetupFiles): Promise<{ changes: Change[]; ops: FileOp[] }> {
  const changes: Change[] = [];
  const ops: FileOp[] = [];
  const themes = (await source.list('themes'))?.folders ?? [];
  for (const name of themes.filter(safeSegment)) {
    const dir = `themes/${name}`;
    const [css, manifest] = [await source.read(`${dir}/theme.css`), await readJson(source, `${dir}/manifest.json`)];
    if (!css || !manifest.raw || (await target.isLink(dir))) continue;
    const [oldCss, oldManifest] = [await target.read(`${dir}/theme.css`), await readJson(target, `${dir}/manifest.json`)];
    const version = isObject(manifest.json) && typeof manifest.json.version === 'string' ? manifest.json.version : '';
    const current = isObject(oldManifest.json) && typeof oldManifest.json.version === 'string' ? oldManifest.json.version : '';
    if (oldCss && (compareVersions(current, version) === 1 || sameBytes(oldCss, css))) continue;
    changes.push({ name: `${name} (theme)`, from: oldCss ? current || '-' : null, to: version || '-' });
    ops.push({ rel: `${dir}/theme.css`, before: oldCss, after: css }, { rel: `${dir}/manifest.json`, before: oldManifest.raw, after: manifest.raw });
  }
  if (!(await target.isLink('snippets'))) {
    for (const file of ((await source.list('snippets'))?.files ?? []).filter((f) => safeSegment(f) && /\.css$/i.test(f))) {
      const rel = `snippets/${file}`;
      const [css, old] = [await source.read(rel), await target.read(rel)];
      if (!css || sameBytes(css, old)) continue;
      changes.push({ name: file, from: old ? `${old.length} B` : null, to: `${css.length} B` });
      ops.push({ rel, before: old, after: css });
    }
  }
  const rel = 'appearance.json';
  const [a, b] = [await readJson(source, rel), await readJson(target, rel)];
  const next = merged(a.json, b.json, NONE);
  if (next) {
    // Snippets only this vault has stay switched on.
    const here = isObject(b.json) ? strings(b.json.enabledCssSnippets) : [];
    const there = isObject(a.json) ? strings(a.json.enabledCssSnippets) : [];
    const known = new Set(((await source.list('snippets'))?.files ?? []).map((f) => f.replace(/\.css$/i, '')));
    const all = [...there, ...here.filter((x) => !there.includes(x) && !known.has(x))];
    if (all.length || 'enabledCssSnippets' in next) next.enabledCssSnippets = [...here.filter((x) => all.includes(x)), ...all.filter((x) => !here.includes(x))];
    const more = changesOf(isObject(b.json) ? b.json : {}, next);
    changes.push(...more);
    if (more.length) ops.push({ rel, before: b.raw, after: bytes(next) });
  }
  return { changes, ops };
}

/** A file that has to be understood before touching anything is damaged. `path` is relative to the configuration folder. */
export class UnreadableError extends Error {
  readonly path: string;
  readonly side: 'source' | 'target';
  constructor(path: string, side: 'source' | 'target') {
    super(path);
    this.path = path;
    this.side = side;
  }
}

/** The list of enabled plugins. A damaged one must not be taken for "none": that would turn every plugin off. */
async function enabledList(files: SetupFiles, side: 'source' | 'target'): Promise<string[]> {
  const { raw, json } = await readJson(files, ENABLED);
  if (raw && !Array.isArray(json)) throw new UnreadableError(ENABLED, side);
  return strings(json);
}

/** Compares two vaults. Only reads. `live`: the target is the vault of this window, where the plugins that do the copying are running. */
export async function planSetup(source: SetupFiles, target: SetupFiles, sourceHas: HasPath, targetHas: HasPath, live = false): Promise<Plan> {
  const [there, here] = [await pluginsOf(source), await pluginsOf(target)];
  const onThere = new Set(await enabledList(source, 'source'));
  const enabledBefore = await enabledList(target, 'target');
  const onHere = new Set(enabledBefore);
  const plugins: PluginItem[] = [];
  for (const p of [...there.values()].sort((a, b) => a.name.localeCompare(b.name))) {
    const mine = here.get(p.id);
    const from = `plugins/${p.folder}`;
    const to = `plugins/${mine?.folder ?? p.id}`;
    const main = await source.read(`${from}/main.js`);
    if (!main) continue;
    const own = OWN_IDS.includes(p.id);
    // Update Radar updates itself in its own way, not by writing over the code that is running.
    if (own && live && mine) continue;
    const linked = await target.isLink(to);
    const order = mine ? compareVersions(p.version, mine.version) : 1;
    const program: ProgramState = linked ? 'linked' : !mine ? 'new' : order === 1 ? 'update' : order === -1 ? 'newerHere' : 'same';
    const programOps: FileOp[] = [];
    if (program === 'new' || program === 'update') {
      for (const f of PROGRAM) {
        const after = f === 'main.js' ? main : await source.read(`${from}/${f}`);
        if (after) programOps.push({ rel: `${to}/${f}`, before: await target.read(`${to}/${f}`), after });
      }
    }
    const item: PluginItem = {
      id: p.id, name: p.name, program, version: p.version, current: mine?.version ?? '',
      turn: onThere.has(p.id) === onHere.has(p.id) ? null : onThere.has(p.id) ? 'on' : mine ? 'off' : null,
      settings: [], settingsCount: 0, left: [], empty: [], syncs: syncsTheVault(p), missing: [], aboutNotes: false, programOps, settingsOps: [],
    };
    if (own && item.turn === 'off') item.turn = null;
    if (!own && !linked) {
      const [data, old] = [await readJson(source, `${from}/data.json`), await readJson(target, `${to}/data.json`)];
      if (data.json !== undefined && data.json !== null && old.json !== null) {
        const clean = withoutSecrets(data.json, old.json);
        const changes = changesOf(old.json, clean.value);
        item.left = clean.left;
        item.empty = clean.empty;
        if (changes.length && canonical(clean.value) !== '{}') {
          item.settings = changes.slice(0, MAX_CHANGES);
          item.settingsCount = changes.length;
          item.settingsOps = [{ rel: `${to}/data.json`, before: old.raw, after: bytes(clean.value) }];
          let notes = 0;
          for (const path of pathLike(clean.value)) {
            if (!(await sourceHas(path)) || (await targetHas(path))) continue;
            item.missing.push(path);
            if (/\.\w{2,6}$/.test(path)) notes++;
          }
          item.aboutNotes = notes >= NOTES_ARE_DATA;
        }
      }
    }
    if (item.programOps.length || item.settingsOps.length || item.turn) plugins.push(item);
  }
  const appJson = await planJson(source, target, 'app.json', VAULT_APP_KEYS);
  const core = await planJson(source, target, 'core-plugins.json', VAULT_CORE_PLUGINS);
  const palette = await planJson(source, target, 'command-palette.json', NONE);
  return {
    plugins,
    hotkeys: await planHotkeys(source, target),
    appearance: await planAppearance(source, target),
    editor: { changes: [...appJson.changes, ...core.changes, ...palette.changes], ops: [...appJson.ops, ...core.ops, ...palette.ops] },
    onlyHere: [...here.values()].filter((p) => !there.has(p.id)).map((p) => p.name).sort((a, b) => a.localeCompare(b)),
    enabledBefore,
  };
}

/** A short print of a text, to tell whether it changed. Not for security. */
function print(s: string): string {
  let [a, b] = [0xdeadbeef, 0x41c6ce57];
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  return `${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}${s.length.toString(36)}`;
}

const without = (v: Json | undefined, skip: ReadonlySet<string>): Json | undefined => (isObject(v) ? merged(v, {}, skip) ?? undefined : v);

/**
 * One print for each part of a setup that can be copied, so that whoever keeps two vaults equal can
 * tell which of them changed since the last time: `plugin:<id>` (its version, then `+` on or `-` off), `settings:<id>`
 * (without passwords or times such as `lastCheck`), `hotkeys`, `appearance` and `editor`.
 */
export async function setupPrints(files: SetupFiles): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  const on = new Set(strings((await readJson(files, ENABLED)).json));
  for (const p of (await pluginsOf(files)).values()) {
    if (OWN_IDS.includes(p.id)) continue;
    out[`plugin:${p.id}`] = `${p.version}${on.has(p.id) ? '+' : '-'}`;
    const { json } = await readJson(files, `plugins/${p.folder}/data.json`);
    if (json !== undefined && json !== null) out[`settings:${p.id}`] = print(canonical(withoutMoments(withoutSecrets(json, undefined).value)));
  }
  out.hotkeys = print(canonical((await readJson(files, 'hotkeys.json')).json));
  const look = [canonical((await readJson(files, 'appearance.json')).json)];
  for (const name of ((await files.list('themes'))?.folders ?? []).filter(safeSegment)) look.push(name, canonical((await readJson(files, `themes/${name}/manifest.json`)).json));
  for (const name of ((await files.list('snippets'))?.files ?? []).filter((f) => safeSegment(f) && /\.css$/i.test(f))) look.push(name, text((await files.read(`snippets/${name}`)) ?? new Uint8Array()));
  out.appearance = print(look.join('\n'));
  out.editor = print(
    [
      canonical(without((await readJson(files, 'app.json')).json, VAULT_APP_KEYS)),
      canonical(without((await readJson(files, 'core-plugins.json')).json, VAULT_CORE_PLUGINS)),
      canonical((await readJson(files, 'command-palette.json')).json),
    ].join('\n'),
  );
  return out;
}

export interface SetupPart {
  key: string;
  name: string;
  changes: number;
  /** How many of those changes replace a value the target already has. */
  replaces: number;
  /** False for what `defaultSelection` leaves unticked; `why` says the reason. */
  safe: boolean;
  why?: 'syncs' | 'notes' | 'older';
}

/** The parts of a plan by the same names as `setupPrints`. */
export function partsOf(plan: Plan): SetupPart[] {
  const out: SetupPart[] = [];
  const replaced = (list: readonly Change[]) => list.filter((c) => c.from !== null).length;
  for (const p of plan.plugins) {
    if (p.programOps.length || p.turn) out.push({ key: `plugin:${p.id}`, name: p.name, changes: 1, replaces: p.current ? 1 : 0, safe: true });
    if (!p.settingsOps.length) continue;
    const why = p.syncs ? 'syncs' : p.aboutNotes ? 'notes' : p.program === 'newerHere' ? 'older' : undefined;
    out.push({ key: `settings:${p.id}`, name: p.name, changes: p.settingsCount, replaces: replaced(p.settings), safe: settingsAreSafe(p), ...(why && { why }) });
  }
  for (const s of ['hotkeys', 'appearance', 'editor'] as const) if (plan[s].ops.length) out.push({ key: s, name: s, changes: plan[s].changes.length, replaces: replaced(plan[s].changes), safe: true });
  return out;
}

/** The selection of exactly those parts. */
export function selectionOf(plan: Plan, keys: readonly string[]): Selection {
  const want = new Set(keys);
  return {
    sections: new Set(SECTIONS.filter((s) => s === 'plugins' || want.has(s))),
    plugins: new Map(plan.plugins.map((p) => [p.id, { plugin: want.has(`plugin:${p.id}`), settings: want.has(`settings:${p.id}`) }])),
  };
}

export const isSame = (p: Plan): boolean => !p.plugins.length && !p.hotkeys.ops.length && !p.appearance.ops.length && !p.editor.ops.length;

/** False for settings that could mix two vaults, are really a list of notes, or come from an older version than the target runs. */
export const settingsAreSafe = (p: PluginItem): boolean => !p.syncs && !p.aboutNotes && p.program !== 'newerHere';

/** Everything ticked, except the settings that are not safe. */
export function defaultSelection(plan: Plan): Selection {
  return {
    sections: new Set(SECTIONS.filter((s) => (s === 'plugins' ? plan.plugins.length : plan[s].ops.length))),
    plugins: new Map(plan.plugins.map((p) => [p.id, { plugin: true, settings: p.settingsOps.length > 0 && settingsAreSafe(p) }])),
  };
}

export interface Work {
  ops: FileOp[];
  /** Plugins whose files change: a running one is turned off while they are written. */
  touched: string[];
  turnOn: string[];
  turnOff: string[];
}

/** What a selection comes down to. */
export function workOf(plan: Plan, sel: Selection): Work {
  const work: Work = { ops: [], touched: [], turnOn: [], turnOff: [] };
  if (sel.sections.has('plugins')) {
    for (const p of plan.plugins) {
      const c = sel.plugins.get(p.id);
      if (!c) continue;
      // Settings can go alone, but not to a vault that does not have the plugin.
      const ops = [...(c.plugin ? p.programOps : []), ...(c.settings && (c.plugin || p.current) ? p.settingsOps : [])];
      if (ops.length) work.touched.push(p.id);
      work.ops.push(...ops);
      if (!c.plugin) continue;
      if (p.turn === 'on') work.turnOn.push(p.id);
      if (p.turn === 'off') work.turnOff.push(p.id);
    }
  }
  for (const s of ['hotkeys', 'appearance', 'editor'] as const) if (sel.sections.has(s)) work.ops.push(...plan[s].ops);
  return work;
}

export const isEmpty = (w: Work): boolean => !w.ops.length && !w.turnOn.length && !w.turnOff.length;

/** What a vault that is open in this window needs around the writing. A closed vault needs nothing. */
export interface LiveVault {
  /** Turns the running plugins among `ids` off, without saving that. */
  pause(ids: readonly string[]): Promise<void>;
  /** Reads the plugins again and leaves exactly `enabled` on, saved. Returns the names of those that did not start. */
  resume(touched: readonly string[], enabled: readonly string[]): Promise<string[]>;
}

export interface CopyRecord {
  at: number;
  /** Name of the vault it came from. */
  source: string;
  /** Files written; `had` = there was one before, kept under `files/`. */
  files: { rel: string; had: boolean }[];
  /** Plugin folders that did not exist before. */
  newFolders: string[];
  touched: string[];
  enabledBefore: string[];
  enabledAfter: string[];
}

export interface Copy extends CopyRecord {
  dir: string;
}

/** The target is not as it was when it was compared. Nothing was written. */
export class ChangedError extends Error {}

const two = (n: number) => String(n).padStart(2, '0');
const stamp = (d: Date) => `${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}`;

function parseRecord(json: Json | undefined, dir: string): Copy | null {
  if (!isObject(json) || typeof json.at !== 'number' || !Array.isArray(json.files)) return null;
  const files = json.files.filter(isObject).map((f) => ({ rel: typeof f.rel === 'string' ? f.rel : '', had: f.had === true }));
  // A record that points outside the configuration folder is not ours.
  if (!files.every((f) => safeRel(f.rel))) return null;
  return {
    dir, at: json.at, source: typeof json.source === 'string' ? json.source : '', files,
    newFolders: strings(json.newFolders).filter((f) => /^plugins\/[^/]+$/.test(f) && safeRel(f)),
    touched: strings(json.touched), enabledBefore: strings(json.enabledBefore), enabledAfter: strings(json.enabledAfter),
  };
}

/** The copies that can still be undone, newest first. */
export async function listCopies(target: SetupFiles): Promise<Copy[]> {
  const out: Copy[] = [];
  for (const dir of (await target.list(SETUP_DIR))?.folders ?? []) {
    if (!safeSegment(dir)) continue;
    const copy = parseRecord((await readJson(target, `${SETUP_DIR}/${dir}/${RECORD}`)).json, dir);
    if (copy) out.push(copy);
  }
  return out.sort((a, b) => b.at - a.at || (b.dir < a.dir ? -1 : 1));
}

async function putBack(target: SetupFiles, copy: Copy): Promise<string[]> {
  const failed: string[] = [];
  for (const f of copy.files) {
    try {
      const old = f.had ? await target.read(`${SETUP_DIR}/${copy.dir}/files/${f.rel}`) : null;
      if (f.had && !old) throw new Error('no copy');
      if (old) await target.write(f.rel, old);
      else await target.remove(f.rel);
    } catch {
      failed.push(f.rel);
    }
  }
  return failed;
}

export interface CopyResult {
  copy: Copy;
  /** Plugins that Obsidian could not turn on after the copy. */
  notStarted: string[];
}

/**
 * Writes the chosen parts into the target. First checks that nothing moved since the comparison,
 * then saves every file it is about to change, then writes. If a write fails, everything goes back.
 */
export async function applySetup(target: SetupFiles, plan: Plan, sel: Selection, source: string, now: Date, live: LiveVault | null): Promise<CopyResult> {
  const work = workOf(plan, sel);
  for (const op of work.ops) if (!safeRel(op.rel)) throw new Error(op.rel);
  const enabledNow = await enabledList(target, 'target');
  if (!same(enabledNow, plan.enabledBefore)) throw new ChangedError();
  for (const op of work.ops) if (!sameBytes(await target.read(op.rel), op.before)) throw new ChangedError();

  const off = new Set(work.turnOff);
  const enabledAfter = [...enabledNow.filter((id) => !off.has(id)), ...work.turnOn.filter((id) => !enabledNow.includes(id))];
  let dir = stamp(now);
  const taken = new Set((await target.list(SETUP_DIR))?.folders ?? []);
  for (let n = 2; taken.has(dir); n++) dir = `${stamp(now)}-${n}`;
  const touched = [...new Set([...work.touched, ...work.turnOff])];
  const copy: Copy = {
    dir, at: now.getTime(), source, touched, enabledBefore: enabledNow, enabledAfter,
    files: work.ops.map((op) => ({ rel: op.rel, had: op.before !== null })),
    newFolders: [],
  };
  for (const p of plan.plugins) {
    if (p.program !== 'new' || !p.programOps.length || !work.touched.includes(p.id)) continue;
    const folder = p.programOps[0].rel.split('/').slice(0, 2).join('/');
    // A folder without a readable manifest may still hold someone's data: only one we make goes away on undo.
    if ((await target.list(folder)) === null) copy.newFolders.push(folder);
  }
  let saved = false;
  try {
    await live?.pause(touched);
    // A plugin may save its settings while it stops: what is kept is what is there now.
    for (const f of copy.files) {
      const old = await target.read(f.rel);
      f.had = old !== null;
      if (old) await target.write(`${SETUP_DIR}/${dir}/files/${f.rel}`, old);
    }
    const record: CopyRecord = { at: copy.at, source, files: copy.files, newFolders: copy.newFolders, touched, enabledBefore: enabledNow, enabledAfter };
    // The saved settings may hold this vault's passwords: people who keep `.obsidian` in git must not commit them.
    await target.write(`${SETUP_DIR}/.gitignore`, encoder.encode('*\n'));
    await target.write(`${SETUP_DIR}/${dir}/${RECORD}`, bytes(record as unknown as Json));
    saved = true;
    // Manifests last: they name the version, so a failure earlier never leaves one ahead of its code.
    const order = (op: FileOp) => (op.rel.endsWith('/manifest.json') ? 1 : 0);
    for (const op of [...work.ops].sort((a, b) => order(a) - order(b))) await target.write(op.rel, op.after);
    if (!live && !same(enabledNow, enabledAfter)) await target.write(ENABLED, bytes(enabledAfter));
  } catch (e) {
    const failed = saved ? await putBack(target, copy) : [];
    if (saved && !live) await target.write(ENABLED, bytes(enabledNow)).catch(() => failed.push(ENABLED));
    // With a file that would not go back, its saved copy is the only one: keep it.
    if (!failed.length) {
      for (const f of copy.newFolders) await target.removeFolder(f).catch(() => undefined);
      await target.removeFolder(`${SETUP_DIR}/${dir}`).catch(() => undefined);
    }
    await live?.resume(touched, enabledNow);
    const reason = e instanceof Error ? e.message : String(e);
    throw new Error(failed.length ? `${reason} (${failed.join(', ')})` : reason);
  }
  const notStarted = live ? await live.resume(touched, enabledAfter) : [];
  for (const old of (await listCopies(target)).slice(KEPT_COPIES)) await target.removeFolder(`${SETUP_DIR}/${old.dir}`).catch(() => undefined);
  return { copy, notStarted };
}

/** Puts the target back as it was before `copy`. Plugins turned on or off by hand since then keep their state. */
export async function undoCopy(target: SetupFiles, copy: Copy, live: LiveVault | null): Promise<void> {
  // Everything is read first, so a damaged copy changes nothing.
  for (const f of copy.files) if (f.had && !(await target.read(`${SETUP_DIR}/${copy.dir}/files/${f.rel}`))) throw new Error(f.rel);
  const now = await enabledList(target, 'target');
  const before = new Set(copy.enabledBefore);
  const after = new Set(copy.enabledAfter);
  const enabled = [...now.filter((id) => !(after.has(id) && !before.has(id))), ...copy.enabledBefore.filter((id) => !after.has(id) && !now.includes(id))];
  const touched = [...new Set([...copy.touched, ...copy.enabledAfter.filter((id) => !before.has(id))])];
  let failed: string[];
  try {
    await live?.pause(touched);
    failed = await putBack(target, copy);
    if (!failed.length) for (const f of copy.newFolders) await target.removeFolder(f);
    if (!live && !same(now, enabled)) await target.write(ENABLED, bytes(enabled));
  } finally {
    await live?.resume(touched, enabled);
  }
  if (failed.length) throw new Error(failed.join(', '));
  await target.removeFolder(`${SETUP_DIR}/${copy.dir}`);
}
