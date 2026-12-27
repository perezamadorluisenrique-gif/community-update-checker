import assert from 'node:assert/strict';
import test from 'node:test';

import { ChangedError, SETUP_DIR, UnreadableError, applySetup, defaultSelection, isEmpty, isSame, listCopies, partsOf, planSetup, safeRel, selectionOf, setupPrints, syncsTheVault, undoCopy, workOf } from '../src/setup/setup.ts';
import type { LiveVault, SetupFiles } from '../src/setup/setup.ts';
import { parseVaults, vaultLabel } from '../src/setup/vaults.ts';

type Tree = Record<string, unknown>;
const enc = (v: unknown) => new TextEncoder().encode(typeof v === 'string' ? v : JSON.stringify(v));

/** A configuration folder in memory. `fail` makes a write to that path throw. */
function vault(tree: Tree, links: string[] = []) {
  const map = new Map<string, Uint8Array>(Object.entries(tree).map(([k, v]) => [k, enc(v)]));
  const state = { fail: '', writes: 0 };
  const files: SetupFiles = {
    read: async (rel) => map.get(rel) ?? null,
    write: async (rel, data) => {
      if (state.fail && rel === state.fail) throw new Error('disk full');
      state.writes++;
      map.set(rel, data);
    },
    remove: async (rel) => void map.delete(rel),
    removeFolder: async (rel) => [...map.keys()].filter((k) => k.startsWith(`${rel}/`)).forEach((k) => map.delete(k)),
    list: async (rel) => {
      const inside = [...map.keys()].filter((k) => k.startsWith(`${rel}/`)).map((k) => k.slice(rel.length + 1));
      if (!inside.length) return null;
      return { files: inside.filter((k) => !k.includes('/')).sort(), folders: [...new Set(inside.filter((k) => k.includes('/')).map((k) => k.split('/')[0]))].sort() };
    },
    isLink: async (rel) => links.includes(rel),
  };
  const dump = () => Object.fromEntries([...map].sort().map(([k, v]) => [k, new TextDecoder().decode(v)]));
  const json = (rel: string) => JSON.parse(new TextDecoder().decode(map.get(rel))) as Record<string, unknown>;
  return { files, map, state, dump, json, set: (rel: string, v: unknown) => void map.set(rel, enc(v)) };
}

const plugin = (id: string, version: string, data?: unknown, extra: Tree = {}): Tree => ({
  [`plugins/${id}/manifest.json`]: { id, name: id.toUpperCase(), version, description: 'Does a thing', ...extra },
  [`plugins/${id}/main.js`]: `code ${id} ${version}`,
  ...(data === undefined ? {} : { [`plugins/${id}/data.json`]: data }),
});
const no = async () => false;
const AT = new Date(2026, 11, 27, 10, 0, 0);

const MAIN = (): Tree => ({
  'community-plugins.json': ['alpha', 'beta', 'fresh', 'update-radar'],
  ...plugin('alpha', '2.0.0', { color: 'red', apiKey: 'SECRET-A', nested: { size: 2 } }),
  ...plugin('beta', '1.0.0', { on: true }),
  ...plugin('fresh', '1.0.0', { token: 'SECRET-B', list: [1] }),
  ...plugin('off', '1.0.0'),
  ...plugin('update-radar', '0.18.0', { minAgeDays: 9 }),
  'hotkeys.json': { 'a:one': [{ modifiers: ['Mod'], key: '1' }], 'a:two': [{ modifiers: ['Mod', 'Shift'], key: 'K' }] },
  'appearance.json': { cssTheme: 'Blue', enabledCssSnippets: ['wide'], baseFontSize: 18 },
  'themes/Blue/theme.css': 'blue 2', 'themes/Blue/manifest.json': { name: 'Blue', version: '2.0.0' },
  'snippets/wide.css': '.wide{}',
  'app.json': { vimMode: true, attachmentFolderPath: 'files-of-main', newFileLocation: 'folder' },
  'core-plugins.json': { graph: true, sync: true, publish: true, 'daily-notes': true },
  'workspace.json': { main: 'of main' }, 'daily-notes.json': { folder: 'Journal' }, 'graph.json': { x: 1 },
});
const OTHER = (): Tree => ({
  'community-plugins.json': ['off', 'only', 'alpha', 'update-radar'],
  ...plugin('alpha', '1.0.0', { color: 'blue', apiKey: 'OWN-KEY', nested: { size: 1 } }),
  ...plugin('beta', '3.0.0', { on: false }),
  ...plugin('off', '1.0.0'),
  ...plugin('only', '1.0.0', { mine: 1 }),
  ...plugin('update-radar', '0.18.0', { minAgeDays: 3 }),
  'hotkeys.json': { 'a:one': [{ modifiers: ['Mod'], key: '7' }], 'mine:cmd': [{ modifiers: ['Shift', 'Mod'], key: 'k' }] },
  'appearance.json': { cssTheme: '', enabledCssSnippets: ['mine'] },
  'snippets/mine.css': '.mine{}',
  'app.json': { vimMode: false, attachmentFolderPath: 'files-of-other' },
  'core-plugins.json': { graph: false, sync: false },
  'workspace.json': { other: 1 },
});
const setup = async () => {
  const [a, b] = [vault(MAIN()), vault(OTHER())];
  return { a, b, plan: await planSetup(a.files, b.files, no, no) };
};

test('comparing writes nothing and lists what differs, by plugin', async () => {
  const { a, b, plan } = await setup();
  assert.equal(a.state.writes + b.state.writes, 0);
  const by = Object.fromEntries(plan.plugins.map((p) => [p.id, p]));
  assert.deepEqual(Object.keys(by).sort(), ['alpha', 'beta', 'fresh', 'off']);
  assert.equal(by.alpha.program, 'update');
  assert.equal(by.beta.program, 'newerHere');
  assert.equal(by.beta.turn, 'on');
  assert.equal(by.fresh.program, 'new');
  assert.equal(by.off.turn, 'off');
  assert.deepEqual(by.alpha.settings, [{ name: 'color', from: 'blue', to: 'red' }, { name: 'nested › size', from: '1', to: '2' }]);
  assert.deepEqual(plan.onlyHere, ['ONLY']);
  assert.deepEqual(plan.hotkeys.clashes, ['mine:cmd']);
  assert.equal(plan.hotkeys.kept, 1);
  assert.ok(!JSON.stringify(plan.plugins.map((p) => [p.settings, p.left])).match(/SECRET|OWN-KEY/));
});

test('a copy brings plugins, settings, hotkeys, theme and editor, and never a password', async () => {
  const { b, plan } = await setup();
  await applySetup(b.files, plan, defaultSelection(plan), 'Main', AT, null);
  assert.deepEqual(b.json('community-plugins.json'), ['only', 'alpha', 'update-radar', 'beta', 'fresh']);
  assert.deepEqual(b.json('plugins/alpha/data.json'), { color: 'red', apiKey: 'OWN-KEY', nested: { size: 2 } });
  assert.deepEqual(b.json('plugins/fresh/data.json'), { list: [1] });
  assert.equal(b.dump()['plugins/alpha/main.js'], 'code alpha 2.0.0');
  assert.equal(b.dump()['plugins/beta/main.js'], 'code beta 3.0.0', 'never goes back to an older version');
  assert.deepEqual(b.json('plugins/only/data.json'), { mine: 1 });
  assert.deepEqual(b.json('plugins/update-radar/data.json'), { minAgeDays: 3 });
  assert.deepEqual(Object.keys(b.json('hotkeys.json')).sort(), ['a:one', 'a:two', 'mine:cmd']);
  assert.deepEqual(b.json('appearance.json'), { cssTheme: 'Blue', enabledCssSnippets: ['mine', 'wide'], baseFontSize: 18 });
  assert.equal(b.dump()['themes/Blue/theme.css'], 'blue 2');
  assert.equal(b.dump()['snippets/mine.css'], '.mine{}');
  assert.deepEqual(b.json('app.json'), { vimMode: true, attachmentFolderPath: 'files-of-other' }, 'where attachments go belongs to each vault');
  assert.deepEqual(b.json('core-plugins.json'), { graph: true, sync: false, 'daily-notes': true }, 'Sync and Publish stay as they were');
  assert.deepEqual(b.json('workspace.json'), { other: 1 });
  assert.ok(!('daily-notes.json' in b.dump()) && !('graph.json' in b.dump()));
  assert.ok(!JSON.stringify(b.dump()).includes('SECRET'));
});

test('after a copy there is nothing left to copy except what was kept on purpose', async () => {
  const { a, b, plan } = await setup();
  await applySetup(b.files, plan, defaultSelection(plan), 'Main', AT, null);
  const again = await planSetup(a.files, b.files, no, no);
  assert.deepEqual(partsOf(again), [{ key: 'settings:beta', name: 'BETA', changes: 1, replaces: 1, safe: false, why: 'older' }], 'settings older than the plugin wait for the user');
});

test('undo leaves every byte as it was, new folders included', async () => {
  const { b, plan } = await setup();
  const before = b.dump();
  const { copy } = await applySetup(b.files, plan, defaultSelection(plan), 'Main', AT, null);
  assert.notDeepEqual(b.dump(), before);
  await undoCopy(b.files, copy, null);
  const after = b.dump();
  delete after[`${SETUP_DIR}/.gitignore`];
  after['community-plugins.json'] = JSON.stringify(JSON.parse(after['community-plugins.json']));
  assert.deepEqual(new Set(JSON.parse(after['community-plugins.json']) as string[]), new Set(JSON.parse(before['community-plugins.json']) as string[]));
  after['community-plugins.json'] = before['community-plugins.json'];
  assert.deepEqual(after, before);
});

test('what was in a plugin folder without a manifest survives a copy, its undo and a failure', async () => {
  for (const fail of ['', 'plugins/a/manifest.json']) {
    const [a, b] = [vault({ 'community-plugins.json': ['a'], ...plugin('a', '1.0.0', { x: 1 }) }), vault({ 'plugins/a/data.json': { x: 0, password: 'mine' }, 'plugins/a/index.db': 'data' })];
    const plan = await planSetup(a.files, b.files, no, no);
    b.state.fail = fail;
    const run = applySetup(b.files, plan, defaultSelection(plan), 'Main', AT, null);
    if (fail) await assert.rejects(run);
    else await undoCopy(b.files, (await run).copy, null);
    assert.deepEqual(b.json('plugins/a/data.json'), { x: 0, password: 'mine' });
    assert.equal(b.dump()['plugins/a/index.db'], 'data');
    assert.ok(!('plugins/a/main.js' in b.dump()));
  }
});

test('a damaged list of enabled plugins stops everything instead of counting as none', async () => {
  const [a, b] = [vault({ ...MAIN(), 'community-plugins.json': '["alpha", "be' }), vault(OTHER())];
  await assert.rejects(planSetup(a.files, b.files, no, no), (e: unknown) => e instanceof UnreadableError && e.side === 'source');
  await assert.rejects(planSetup(b.files, a.files, no, no), (e: unknown) => e instanceof UnreadableError && e.side === 'target');
});

test('if stopping the plugins fails they are started again', async () => {
  const { b, plan } = await setup();
  const before = b.dump();
  let resumed = '';
  const live: LiveVault = { pause: () => Promise.reject(new Error('stuck')), resume: async (_t, on) => ((resumed = on.join()), []) };
  await assert.rejects(applySetup(b.files, plan, defaultSelection(plan), 'Main', AT, live), /stuck/);
  assert.equal(resumed, 'off,only,alpha,update-radar');
  assert.deepEqual(b.dump(), before);
});

test('undo keeps a plugin turned on by hand after the copy', async () => {
  const { b, plan } = await setup();
  const { copy } = await applySetup(b.files, plan, defaultSelection(plan), 'Main', AT, null);
  b.set('community-plugins.json', [...(b.json('community-plugins.json') as unknown as string[]), 'later']);
  await undoCopy(b.files, copy, null);
  assert.deepEqual((b.json('community-plugins.json') as unknown as string[]).sort(), ['alpha', 'later', 'off', 'only', 'update-radar']);
});

test('a damaged copy is not undone by halves', async () => {
  const { b, plan } = await setup();
  const { copy } = await applySetup(b.files, plan, defaultSelection(plan), 'Main', AT, null);
  b.map.delete(`${SETUP_DIR}/${copy.dir}/files/hotkeys.json`);
  const before = b.dump();
  await assert.rejects(undoCopy(b.files, copy, null));
  assert.deepEqual(b.dump(), before);
});

test('if a write fails, everything goes back and no copy is listed', async () => {
  for (const at of ['plugins/alpha/manifest.json', 'plugins/fresh/main.js', 'app.json', 'community-plugins.json']) {
    const { b, plan } = await setup();
    const before = b.dump();
    b.state.fail = at;
    if (at === 'community-plugins.json') {
      // The list itself cannot be written, going back included: the saved copy is then kept.
      await assert.rejects(applySetup(b.files, plan, defaultSelection(plan), 'Main', AT, null), /disk full/);
      assert.equal((await listCopies(b.files)).length, 1);
      continue;
    }
    // The same file cannot be written back either, but it never changed.
    await assert.rejects(applySetup(b.files, plan, defaultSelection(plan), 'Main', AT, null), /disk full/);
    const after = Object.fromEntries(Object.entries(b.dump()).filter(([k]) => !k.startsWith(SETUP_DIR) && k !== 'community-plugins.json'));
    delete before['community-plugins.json'];
    assert.deepEqual(after, before, at);
  }
});

test('if the vault moved since the comparison nothing is written', async () => {
  for (const [rel, value] of [['hotkeys.json', { x: [] }], ['community-plugins.json', ['alpha']], ['plugins/fresh/main.js', 'someone installed it']] as const) {
    const { b, plan } = await setup();
    b.set(rel, value);
    const before = b.dump();
    await assert.rejects(applySetup(b.files, plan, defaultSelection(plan), 'Main', AT, null), ChangedError);
    assert.deepEqual(b.dump(), before);
  }
});

test('only what is ticked is copied; settings alone go to a plugin that is there, not to one that is not', async () => {
  const { b, plan } = await setup();
  const sel = { sections: new Set(['plugins'] as const), plugins: new Map([['alpha', { plugin: false, settings: true }], ['fresh', { plugin: false, settings: true }], ['off', { plugin: false, settings: false }]]) };
  assert.deepEqual(workOf(plan, sel).ops.map((o) => o.rel), ['plugins/alpha/data.json']);
  await applySetup(b.files, plan, sel, 'Main', AT, null);
  assert.equal(b.dump()['plugins/alpha/main.js'], 'code alpha 1.0.0');
  assert.deepEqual(b.json('plugins/alpha/data.json').color, 'red');
  assert.ok(isEmpty(workOf(plan, { sections: new Set(), plugins: defaultSelection(plan).plugins })));
});

test('the open vault: plugins stop before the writing and start after, also when it fails', async () => {
  for (const fail of ['', 'plugins/alpha/main.js']) {
    const { b, plan } = await setup();
    b.state.fail = fail;
    const log: string[] = [];
    const live: LiveVault = {
      pause: async (ids) => {
        log.push(`pause ${ids.join()}`);
        // A plugin that saves its settings when it stops.
        b.set('plugins/alpha/data.json', { color: 'green' });
      },
      resume: async (_t, on) => (log.push(`resume ${on.join()} ${b.dump()['plugins/alpha/main.js']}`), ['ALPHA']),
    };
    const run = applySetup(b.files, plan, defaultSelection(plan), 'Main', AT, live);
    if (fail) {
      await assert.rejects(run, /disk full/);
      assert.deepEqual(log, ['pause alpha,fresh,off', 'resume off,only,alpha,update-radar code alpha 1.0.0']);
      assert.deepEqual(b.json('plugins/alpha/data.json'), { color: 'green' });
    } else {
      const { copy, notStarted } = await run;
      assert.deepEqual(notStarted, ['ALPHA']);
      assert.deepEqual(log, ['pause alpha,fresh,off', 'resume only,alpha,update-radar,beta,fresh code alpha 2.0.0']);
      await undoCopy(b.files, copy, live);
      assert.deepEqual(b.json('plugins/alpha/data.json'), { color: 'green' }, 'what it saved on stopping is what goes back');
    }
  }
});

test('the plugins that copy are left alone in the open vault', async () => {
  const [a, b] = [vault({ ...MAIN(), ...plugin('update-radar', '0.19.0') }), vault(OTHER())];
  assert.ok((await planSetup(a.files, b.files, no, no)).plugins.some((p) => p.id === 'update-radar'));
  assert.ok(!(await planSetup(a.files, b.files, no, no, true)).plugins.some((p) => p.id === 'update-radar'));
  const off = vault({ ...MAIN(), 'community-plugins.json': [] });
  assert.equal((await planSetup(off.files, b.files, no, no)).plugins.find((p) => p.id === 'update-radar'), undefined, 'never turned off');
});

test('a linked plugin folder is not written through', async () => {
  const [a, b] = [vault(MAIN()), vault(OTHER(), ['plugins/alpha'])];
  const p = (await planSetup(a.files, b.files, no, no)).plugins.find((x) => x.id === 'alpha');
  assert.equal(p, undefined);
});

test('settings of a plugin that syncs start unticked', async () => {
  const [a, b] = [vault({ 'community-plugins.json': ['s'], ...plugin('s', '1.0.0', { branch: 'x' }, { name: 'Vault sync', description: 'Sync your notes with a server' }) }), vault({})];
  const plan = await planSetup(a.files, b.files, no, no);
  assert.deepEqual(defaultSelection(plan).plugins.get('s'), { plugin: true, settings: false });
  assert.ok(syncsTheVault({ id: 'obsidian-git', name: 'Git', description: '' }));
  assert.ok(!syncsTheVault({ id: 'dataview', name: 'Dataview', description: 'Complex data views for the data-obsessed.' }));
  assert.ok(!syncsTheVault({ id: 'obsidian-tasks-plugin', name: 'Tasks', description: 'Track tasks across your vault.' }));
});

test('folders the target lacks are named, and a list of notes is not taken for settings', async () => {
  const notes = Array.from({ length: 20 }, (_, i) => `Notes/n${i}.md`);
  const [a, b] = [vault({ ...plugin('t', '1.0.0', { folder: 'Templates', other: 'Not a folder' }), ...plugin('recent', '1.0.0', { files: notes }) }), vault({})];
  const plan = await planSetup(a.files, b.files, async (p) => p === 'Templates' || notes.includes(p), no);
  assert.deepEqual(plan.plugins.find((p) => p.id === 't')?.missing, ['Templates']);
  assert.equal(plan.plugins.find((p) => p.id === 'recent')?.aboutNotes, true);
  assert.equal(defaultSelection(plan).plugins.get('recent')?.settings, false);
});

test('names from a vault cannot lead outside its folder', async () => {
  for (const bad of ['../x', 'a/../b', '/etc', 'a\\b', 'c:/x', 'a//b', '.']) assert.equal(safeRel(bad), false, bad);
  assert.ok(safeRel('plugins/x/data.json'));
  const [a, b] = [vault({ 'plugins/evil/manifest.json': { id: '../../evil', name: 'E', version: '1.0.0' }, 'plugins/evil/main.js': 'x' }), vault({})];
  assert.deepEqual((await planSetup(a.files, b.files, no, no)).plugins, []);
  b.set(`${SETUP_DIR}/x/copy.json`, { at: 1, files: [{ rel: '../../x', had: false }] });
  assert.deepEqual(await listCopies(b.files), []);
});

test('files that are not JSON are left alone', async () => {
  const [a, b] = [vault({ 'hotkeys.json': '{broken', 'app.json': '[]', ...plugin('p', '1.0.0', '{broken') }), vault({ ...plugin('p', '1.0.0', { a: 1 }), 'hotkeys.json': {} })];
  assert.ok(isSame(await planSetup(a.files, b.files, no, no)));
  const [c, d] = [vault(plugin('p', '1.0.0', { a: 2 })), vault(plugin('p', '1.0.0', '{broken'))];
  assert.ok(isSame(await planSetup(c.files, d.files, no, no)), 'broken settings of the target are not overwritten');
});

test('three copies are kept, each in its own folder', async () => {
  const [a, b] = [vault({ 'app.json': { n: 0 } }), vault({ 'app.json': { n: -1 } })];
  for (let n = 0; n < 5; n++) {
    a.set('app.json', { n });
    const plan = await planSetup(a.files, b.files, no, no);
    await applySetup(b.files, plan, defaultSelection(plan), 'Main', n < 2 ? AT : new Date(AT.getTime() + n * 1000), null);
  }
  const copies = await listCopies(b.files);
  assert.equal(copies.length, 3);
  await undoCopy(b.files, copies[0], null);
  assert.deepEqual(b.json('app.json'), { n: 3 });
});

test('prints change only for the part that changed, and not for a password', async () => {
  const [a, b] = [vault(MAIN()), vault(MAIN())];
  const before = await setupPrints(a.files);
  assert.deepEqual(before, await setupPrints(b.files));
  assert.ok(!Object.keys(before).some((k) => k.includes('update-radar')));
  a.set('plugins/alpha/data.json', { nested: { size: 2 }, apiKey: 'another', color: 'red' });
  assert.deepEqual(await setupPrints(a.files), before, 'neither the order nor the password counts');
  a.set('plugins/alpha/data.json', { color: 'black' });
  a.set('app.json', { vimMode: true, attachmentFolderPath: 'elsewhere', newFileLocation: 'folder' });
  a.set('snippets/wide.css', '.wider{}');
  const after = await setupPrints(a.files);
  assert.deepEqual(Object.keys(after).filter((k) => after[k] !== before[k]).sort(), ['appearance', 'settings:alpha']);
});

test('parts and selection speak the same names', async () => {
  const { plan } = await setup();
  assert.deepEqual(partsOf(plan).map((p) => p.key).sort(), ['appearance', 'editor', 'hotkeys', 'plugin:alpha', 'plugin:beta', 'plugin:fresh', 'plugin:off', 'settings:alpha', 'settings:beta', 'settings:fresh']);
  const work = workOf(plan, selectionOf(plan, ['hotkeys', 'settings:beta']));
  assert.deepEqual(work.ops.map((o) => o.rel), ['plugins/beta/data.json', 'hotkeys.json']);
  assert.ok(isEmpty(workOf(plan, selectionOf(plan, ['plugin:nothing']))));
});

test('the preview hides a key that only the target has, also inside a list', async () => {
  const key = `sk-${'a1B2'.repeat(6)}`;
  const [a, b] = [vault(plugin('p', '1.0.0', { models: [{ name: 'y' }] })), vault(plugin('p', '1.0.0', { models: [{ name: 'x', apiKey: 'OWN' }], odd: key }))];
  const { plugins } = await planSetup(a.files, b.files, no, no);
  assert.equal(plugins[0].settings.length, 1);
  assert.ok(!JSON.stringify(plugins[0].settings).match(/OWN|sk-/));
});

test('vaults come from what Obsidian answers, newest first, and twins show their path', () => {
  const all = parseVaults({ a: { path: '/w/Notes', ts: 1 }, b: { path: 'C:\\p\\Notes\\', ts: 5, open: true }, c: { path: '/w/Work', ts: 3 }, d: { ts: 1 }, e: null });
  assert.deepEqual(all.map((v) => [v.id, v.name, v.open]), [['b', 'Notes', true], ['c', 'Work', false], ['a', 'Notes', false]]);
  assert.equal(vaultLabel(all[1], all), 'Work');
  assert.equal(vaultLabel(all[2], all), 'Notes (/w/Notes)');
  for (const bad of [null, undefined, 'x', 3, []]) assert.deepEqual(parseVaults(bad), []);
});
