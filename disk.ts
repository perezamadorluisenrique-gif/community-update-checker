// The one place that reads or writes files outside this vault: the configuration folders of the
// other vaults on this computer, and only from "One setup for all your vaults". Desktop only, and
// nothing is loaded until that window is opened (on a phone there is no `require`).
import { Platform } from 'obsidian';
import type { App } from 'obsidian';

import type { HasPath, LiveVault, SetupFiles } from './src/setup/setup.ts';
import { safeRel } from './src/setup/setup.ts';
import { parseVaults } from './src/setup/vaults.ts';
import type { Vault } from './src/setup/vaults.ts';
import { t } from './src/i18n.ts';

interface Dirent {
  name: string;
  isFile(): boolean;
  isDirectory(): boolean;
  isSymbolicLink(): boolean;
}
interface FsPromises {
  readFile(path: string): Promise<Uint8Array>;
  writeFile(path: string, data: Uint8Array): Promise<void>;
  rename(from: string, to: string): Promise<void>;
  mkdir(path: string, options: { recursive: boolean }): Promise<unknown>;
  rm(path: string, options: { recursive?: boolean; force: boolean }): Promise<void>;
  readdir(path: string, options: { withFileTypes: true }): Promise<Dirent[]>;
  lstat(path: string): Promise<{ isSymbolicLink(): boolean }>;
  stat(path: string): Promise<{ isDirectory(): boolean }>;
  realpath(path: string): Promise<string>;
}
interface NodeTools {
  fs: FsPromises;
  join: (...parts: string[]) => string;
  vaultList: () => unknown;
}

function node(): NodeTools | null {
  if (!Platform.isDesktopApp || Platform.isMobile) return null;
  const load = (window as unknown as { require?: (this: void, name: string) => unknown }).require;
  if (typeof load !== 'function') return null;
  try {
    const fs = (load('fs') as { promises: FsPromises }).promises;
    const path = load('path') as { join(...parts: string[]): string };
    const { ipcRenderer } = load('electron') as { ipcRenderer: { sendSync(channel: string): unknown } };
    return { fs, join: (...parts) => path.join(...parts), vaultList: () => ipcRenderer.sendSync('vault-list') };
  } catch {
    return null;
  }
}

/** False on phones and tablets, and on an Obsidian that does not say which vaults it knows. */
export function canShareSetup(app: App): boolean {
  return node() !== null && !!(app as unknown as { plugins?: unknown }).plugins;
}

/** Every vault Obsidian knows on this computer. The one of this window has `id === thisVault(app)`. */
export function listVaults(): Vault[] {
  try {
    return parseVaults(node()?.vaultList());
  } catch {
    return [];
  }
}

export const thisVault = (app: App): string => (app as unknown as { appId?: string }).appId ?? '';

const code = (e: unknown): string => (e as { code?: string } | null)?.code ?? '';
const absent = (e: unknown): boolean => code(e) === 'ENOENT' || code(e) === 'ENOTDIR';

/** The configuration folder of a vault: `.obsidian`, unless that vault was told to use another one. */
function configFolder(app: App, vault: Vault): string {
  if (vault.id === thisVault(app)) return app.vault.configDir;
  // Obsidian keeps "Override config folder" here, by vault.
  const custom = window.localStorage.getItem(`${vault.id}-config`);
  if (custom) {
    try {
      const parsed = JSON.parse(custom) as unknown;
      if (typeof parsed === 'string' && /^\.[^\\/]+$/.test(parsed)) return parsed;
    } catch {
      if (/^\.[^\\/"]+$/.test(custom)) return custom;
    }
  }
  return ['.', 'obsidian'].join('');
}

export interface OpenedVault {
  files: SetupFiles;
  has: HasPath;
}

/** Reads and writes the configuration folder of `vault`, and nothing outside it. */
export async function openVault(app: App, vault: Vault): Promise<OpenedVault> {
  const n = node();
  if (!n) throw new Error(t('setup.desktopOnly'));
  const { fs, join } = n;
  const root = join(vault.path, configFolder(app, vault));
  try {
    if (!(await fs.stat(vault.path)).isDirectory()) throw new Error();
  } catch {
    throw new Error(t('setup.gone', { path: vault.path }));
  }
  const at = (rel: string): string => {
    if (!safeRel(rel)) throw new Error(rel);
    return join(root, ...rel.split('/'));
  };
  const files: SetupFiles = {
    read: async (rel) => {
      try {
        return await fs.readFile(at(rel));
      } catch (e) {
        if (absent(e) || code(e) === 'EISDIR') return null;
        throw e;
      }
    },
    write: async (rel, data) => {
      const path = at(rel);
      const segments = rel.split('/');
      await fs.mkdir(join(root, ...segments.slice(0, -1)), { recursive: true });
      // Written beside it and renamed, so a cut never leaves half a file. A linked file is written through its link.
      const linked = await fs.lstat(path).then((s) => s.isSymbolicLink(), () => false);
      if (linked) return fs.writeFile(path, data);
      const temp = `${path}.update-radar-tmp`;
      try {
        await fs.writeFile(temp, data);
        await fs.rename(temp, path).catch(async (e: unknown) => {
          // Windows refuses to rename over a file another program is reading. Anything else (a full disk) must not touch the file.
          if (!['EPERM', 'EACCES', 'EBUSY'].includes(code(e))) throw e;
          await fs.writeFile(path, data);
        });
      } finally {
        await fs.rm(temp, { force: true }).catch(() => undefined);
      }
    },
    remove: (rel) => fs.rm(at(rel), { force: true }),
    removeFolder: (rel) => fs.rm(at(rel), { recursive: true, force: true }),
    list: async (rel) => {
      try {
        const out = { files: [] as string[], folders: [] as string[] };
        for (const d of await fs.readdir(at(rel), { withFileTypes: true })) {
          const folder = d.isDirectory() || (d.isSymbolicLink() && (await fs.stat(join(at(rel), d.name)).then((s) => s.isDirectory(), () => false)));
          (folder ? out.folders : out.files).push(d.name);
        }
        out.files.sort();
        out.folders.sort();
        return out;
      } catch (e) {
        if (absent(e)) return null;
        throw e;
      }
    },
    isLink: async (rel) => {
      // `plugins` itself may be the link: everything under it is then somewhere else too.
      const segments = rel.split('/');
      for (let n = 1; n <= segments.length; n++) {
        if (await fs.lstat(at(segments.slice(0, n).join('/'))).then((s) => s.isSymbolicLink(), () => false)) return true;
      }
      return false;
    },
  };
  const has: HasPath = async (rel) => {
    const tries = /\.\w{2,6}$/.test(rel) ? [rel] : [rel, `${rel}.md`];
    for (const p of tries) {
      if (p.split('/').includes('..')) continue;
      if (await fs.lstat(join(vault.path, ...p.split('/'))).then(() => true, () => false)) return true;
    }
    return false;
  };
  return { files, has };
}

/** True when both vaults already use the very same folder (people link `.obsidian` by hand). */
export async function sameFolder(app: App, a: Vault, b: Vault): Promise<boolean> {
  const n = node();
  if (!n) return false;
  const real = (v: Vault) => n.fs.realpath(n.join(v.path, configFolder(app, v))).catch(() => `?${v.id}`);
  return (await real(a)) === (await real(b));
}

interface LiveManager {
  enabledPlugins: Set<string>;
  plugins: Record<string, unknown>;
  manifests: Record<string, { id: string; name: string }>;
  disablePlugin(id: string): Promise<void>;
  enablePlugin(id: string): Promise<boolean | void>;
  loadManifests(): Promise<void>;
  enablePluginAndSave(id: string): Promise<boolean | void>;
  disablePluginAndSave(id: string): Promise<void>;
  saveConfig?: () => Promise<unknown>;
}

/** The other vaults that use the very same configuration folder as `vault`: whatever is written in one is written in all. */
export async function sharing(app: App, vault: Vault, all: readonly Vault[]): Promise<Vault[]> {
  const out: Vault[] = [];
  for (const v of all) if (v.id !== vault.id && (await sameFolder(app, vault, v))) out.push(v);
  return out;
}

interface CorePlugin {
  enabled?: boolean;
  enable?(byUser: boolean): unknown;
  disable?(byUser: boolean): unknown;
}

/**
 * Obsidian notices by itself new hotkeys, themes and editor settings on disk, but not which core
 * plugins and which snippets are on: with the old list in memory it would write it back later.
 */
async function matchDisk(app: App): Promise<void> {
  const { adapter, configDir } = app.vault;
  const read = async (name: string): Promise<Record<string, unknown>> => {
    try {
      const json = JSON.parse(await adapter.read(`${configDir}/${name}.json`)) as unknown;
      return typeof json === 'object' && json !== null && !Array.isArray(json) ? (json as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  };
  const { internalPlugins, customCss } = app as unknown as {
    internalPlugins?: { plugins?: Record<string, CorePlugin | undefined>; saveConfig?: () => Promise<unknown> };
    customCss?: { enabledSnippets?: unknown; readSnippets?: (apply: boolean) => unknown };
  };
  for (const [id, on] of Object.entries(await read('core-plugins'))) {
    const core = internalPlugins?.plugins?.[id];
    if (!core || id === 'sync' || id === 'publish' || typeof on !== 'boolean' || core.enabled === on) continue;
    await (on ? core.enable?.(true) : core.disable?.(true));
  }
  if (typeof internalPlugins?.saveConfig === 'function') await internalPlugins.saveConfig();
  const wanted = (await read('appearance')).enabledCssSnippets;
  if (customCss?.enabledSnippets instanceof Set && typeof customCss.readSnippets === 'function') {
    customCss.enabledSnippets = new Set(Array.isArray(wanted) ? wanted : []);
    await customCss.readSnippets(true);
  }
}

/** Turns plugins of the open vault off while their files change, and on again after. `self` is never stopped. */
export function liveVault(app: App, self: readonly string[]): LiveVault {
  const pm = (app as unknown as { plugins: LiveManager }).plugins;
  const calls = ['disablePlugin', 'enablePlugin', 'loadManifests', 'enablePluginAndSave', 'disablePluginAndSave'] as const;
  if (!pm || !(pm.enabledPlugins instanceof Set) || !calls.every((c) => typeof pm[c] === 'function')) throw new Error(t('error.noLoader'));
  return {
    pause: async (ids) => {
      for (const id of ids) if (!self.includes(id) && pm.plugins[id]) await pm.disablePlugin(id);
    },
    resume: async (touched, enabled) => {
      const failed: string[] = [];
      await pm.loadManifests();
      const want = new Set(enabled);
      for (const id of [...new Set([...pm.enabledPlugins, ...touched])]) if (!want.has(id) && !self.includes(id)) await pm.disablePluginAndSave(id);
      for (const id of enabled) {
        if (!pm.manifests[id]) continue;
        if (!pm.plugins[id]) {
          try {
            if ((await pm.enablePluginAndSave(id)) === false) failed.push(pm.manifests[id].name);
          } catch {
            failed.push(pm.manifests[id].name);
          }
        }
        pm.enabledPlugins.add(id);
      }
      // Obsidian saves the list a moment later; an undo right after must read the new one.
      if (typeof pm.saveConfig === 'function') await pm.saveConfig();
      // The files are already right: at worst this shows after restarting Obsidian.
      await matchDisk(app).catch((e: unknown) => console.warn('update-radar: could not refresh core plugins or snippets', e));
      return failed;
    },
  };
}
