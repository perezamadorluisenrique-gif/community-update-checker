// What other plugins can do with "One setup for all your vaults" (API 1.4): only from another vault
// into the one of this window, the same comparison, copy and undo as the window.
import type { App } from 'obsidian';

import { listVaults, liveVault, openVault, sharing, thisVault } from './disk.ts';
import type { OpenedVault } from './disk.ts';
import type { SetupApi } from './src/api.ts';
import { OWN_IDS, applySetup, isEmpty, listCopies, partsOf, planSetup, selectionOf, setupPrints, undoCopy, workOf } from './src/setup/setup.ts';
import { t } from './src/i18n.ts';

export function setupApi(app: App): SetupApi {
  const open = async (from: string): Promise<{ name: string; source: OpenedVault; here: OpenedVault }> => {
    const all = listVaults();
    const [source, here] = [all.find((v) => v.id === from), all.find((v) => v.id === thisVault(app))];
    if (!source || !here || source === here) throw new Error(t('setup.gone', { path: source?.path ?? from }));
    const shared = await sharing(app, here, all);
    if (shared.includes(source)) throw new Error(t('setup.sameFolder'));
    // Another window runs with these very files.
    const busy = shared.find((v) => v.open);
    if (busy) throw new Error(t('setup.isOpen', { vault: busy.name }));
    return { name: source.name, source: await openVault(app, source), here: await openVault(app, here) };
  };
  return {
    vaults: () => listVaults().map((v) => ({ ...v, current: v.id === thisVault(app) })),
    compare: async (from) => {
      const { source, here } = await open(from);
      const plan = await planSetup(source.files, here.files, source.has, here.has, true);
      return { parts: partsOf(plan), there: await setupPrints(source.files), here: await setupPrints(here.files) };
    },
    copy: async (from, keys) => {
      const { name, source, here } = await open(from);
      const plan = await planSetup(source.files, here.files, source.has, here.has, true);
      const selection = selectionOf(plan, keys);
      if (isEmpty(workOf(plan, selection))) return null;
      const { copy, notStarted } = await applySetup(here.files, plan, selection, name, new Date(), liveVault(app, OWN_IDS));
      return { id: copy.dir, notStarted };
    },
    undo: async (id) => {
      const me = listVaults().find((v) => v.id === thisVault(app));
      if (!me) throw new Error(t('setup.desktopOnly'));
      const { files } = await openVault(app, me);
      const copy = (await listCopies(files)).find((c) => c.dir === id);
      if (!copy) throw new Error(t('setup.gone', { path: id }));
      await undoCopy(files, copy, liveVault(app, OWN_IDS));
    },
  };
}
