// The "One setup for all your vaults" window: pick two vaults, see what would change, copy, undo.
import { ButtonComponent, DropdownComponent, Modal, Notice } from 'obsidian';
import type { App } from 'obsidian';

import { listVaults, liveVault, openVault, sharing, thisVault } from './disk.ts';
import type { OpenedVault } from './disk.ts';
import { ChangedError, OWN_IDS, UnreadableError, applySetup, defaultSelection, isEmpty, isSame, listCopies, planSetup, settingsAreSafe, undoCopy, workOf } from './src/setup/setup.ts';
import type { Change, Copy, Plan, PluginChoice, PluginItem, Section, Selection } from './src/setup/setup.ts';
import { vaultLabel } from './src/setup/vaults.ts';
import type { Vault } from './src/setup/vaults.ts';
import { t } from './src/i18n.ts';

const NAMES_SHOWN = 6;
/** From this many plugins on there is a box to filter them. */
const FILTER_FROM = 12;
const reasonOf = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/** "a, b, c and 4 more". */
function names(list: readonly string[]): string {
  const shown = list.slice(0, NAMES_SHOWN).join(', ');
  return list.length > NAMES_SHOWN ? t('setup.andMore', { list: shown, count: list.length - NAMES_SHOWN }) : shown;
}

export class SetupModal extends Modal {
  private vaults: Vault[] = [];
  private from = '';
  private to = '';
  private plan: Plan | null = null;
  private target: OpenedVault | null = null;
  private copies: Copy[] = [];
  /** Other vaults that use the target's very folder: they change with it. */
  private shared: Vault[] = [];
  private sections = new Set<Section>();
  private plugins = new Map<string, PluginChoice>();
  /** A comparison that ends after another one was asked for is thrown away. */
  private turn = 0;
  private busy = false;
  private fromBox: DropdownComponent | null = null;
  private toBox: DropdownComponent | null = null;
  private swapButton: ButtonComponent | null = null;
  private statusEl: HTMLElement | null = null;
  private bodyEl: HTMLElement | null = null;
  private footEl: HTMLElement | null = null;

  constructor(app: App) {
    super(app);
  }

  onOpen() {
    this.modalEl.addClass('puc-modal', 'puc-setup');
    this.setTitle(t('setup.title'));
    this.contentEl.createDiv({ cls: 'puc-note', text: t('setup.intro') });
    const pick = this.contentEl.createDiv({ cls: 'puc-setup-pick' });
    // Only this line is read aloud when it changes, never the whole preview. It takes the focus after a copy.
    this.statusEl = this.contentEl.createDiv({ cls: 'puc-setup-status', attr: { role: 'status', tabindex: '-1' } });
    this.bodyEl = this.contentEl.createDiv({ cls: 'puc-setup-body' });
    this.footEl = this.contentEl.createDiv({ cls: 'puc-setup-foot' });
    this.vaults = listVaults();
    this.to = thisVault(this.app);
    // The vault used last after this one is the likeliest main one.
    this.from = this.vaults.find((v) => v.id !== this.to)?.id ?? '';
    if (!this.from || !this.vaults.some((v) => v.id === this.to)) {
      this.say(t('setup.oneVault'));
      return;
    }
    this.drawPick(pick);
    void this.compare();
  }

  onClose() {
    this.turn++;
    this.contentEl.empty();
  }

  private vault(id: string): Vault {
    return this.vaults.find((v) => v.id === id) ?? { id, path: '', name: '?', open: false };
  }
  private name(id: string): string {
    return vaultLabel(this.vault(id), this.vaults);
  }

  /** One line above the preview: what it is doing, or how the last copy ended. */
  private status(text: string, done = false) {
    this.statusEl?.setText(text);
    this.statusEl?.toggleClass('puc-setup-done', done);
  }

  private say(text: string) {
    this.bodyEl?.empty();
    this.footEl?.empty();
    this.status(text);
  }

  private drawPick(root: HTMLElement) {
    const pick = (label: string, change: (id: string) => void): DropdownComponent => {
      const field = root.createEl('label', { cls: 'puc-setup-field' });
      field.createSpan({ cls: 'puc-setup-label', text: label });
      const box = new DropdownComponent(field);
      for (const v of this.vaults) box.addOption(v.id, v.id === thisVault(this.app) ? t('setup.thisVault', { vault: this.name(v.id) }) : this.name(v.id));
      return box.onChange(change);
    };
    const set = (from: string, to: string) => {
      this.from = from;
      this.to = to;
      this.showPick();
      void this.compare();
    };
    // Picking the vault of the other side swaps them, so both are always different.
    this.fromBox = pick(t('setup.from'), (id) => set(id, id === this.to ? this.from : this.to));
    this.swapButton = new ButtonComponent(root)
      .setIcon('arrow-left-right')
      .setTooltip(t('setup.swap'))
      .onClick(() => set(this.to, this.from));
    this.swapButton.buttonEl.addClass('puc-setup-swap');
    this.toBox = pick(t('setup.to'), (id) => set(id === this.from ? this.to : this.from, id));
    this.showPick();
  }

  /** Same boxes, new values: drawing them again would take the keyboard focus away. */
  private showPick() {
    this.fromBox?.setValue(this.from).setDisabled(this.busy);
    this.toBox?.setValue(this.to).setDisabled(this.busy);
    this.swapButton?.setDisabled(this.busy);
  }

  private get chosen(): Selection {
    return { sections: this.sections, plugins: this.plugins };
  }

  private get live(): boolean {
    return this.to === thisVault(this.app);
  }

  private async compare(note = '') {
    const turn = ++this.turn;
    const [from, to] = [this.vault(this.from), this.vault(this.to)];
    this.plan = null;
    if (!note) this.say(t('setup.comparing'));
    try {
      const shared = await sharing(this.app, to, this.vaults);
      if (turn !== this.turn) return;
      if (shared.some((v) => v.id === from.id)) {
        this.say(t('setup.sameFolder'));
        return;
      }
      const source = await openVault(this.app, from);
      const target = await openVault(this.app, to);
      const [plan, copies] = [await planSetup(source.files, target.files, source.has, target.has, this.live), await listCopies(target.files)];
      if (turn !== this.turn) return;
      this.shared = shared;
      this.plan = plan;
      this.target = target;
      this.copies = copies;
      const sel = defaultSelection(plan);
      this.sections = new Set(sel.sections);
      this.plugins = new Map(sel.plugins);
      this.draw(note);
    } catch (e) {
      if (turn !== this.turn) return;
      this.say(e instanceof UnreadableError ? t('setup.unreadable', { path: e.path, vault: this.name(e.side === 'source' ? this.from : this.to) }) : reasonOf(e));
    }
  }

  private draw(note: string) {
    const { bodyEl: root, plan } = this;
    if (!root || !plan) return;
    root.empty();
    this.status(note || (isSame(plan) ? t('setup.same') : ''), !!note);
    const vault = this.name(this.to);
    this.pluginsSection(root, plan);
    this.section(root, 'hotkeys', t('setup.hotkeys', { count: plan.hotkeys.changes.length }), plan.hotkeys.changes, (box) => {
      if (plan.hotkeys.clashes.length) box.createDiv({ cls: 'puc-note puc-setup-warn', text: t('setup.clash', { vault, list: names(plan.hotkeys.clashes.map((id) => this.command(id))) }) });
    });
    this.section(root, 'appearance', t('setup.appearance', { count: plan.appearance.changes.length }), plan.appearance.changes);
    this.section(root, 'editor', t('setup.editor', { count: plan.editor.changes.length }), plan.editor.changes);
    const left = plan.plugins.reduce((n, p) => n + p.left.length, 0);
    if (left) root.createDiv({ cls: 'puc-note', text: t('setup.leftTotal', { count: left }) });
    if (plan.onlyHere.length && !isSame(plan)) root.createDiv({ cls: 'puc-note', text: t('setup.onlyHere', { vault, list: names(plan.onlyHere) }) });
    this.foot();
  }

  /** A hotkey's command by the name people see, when this window knows it. */
  private command(id: string): string {
    const known = (this.app as unknown as { commands?: { commands?: Record<string, { name?: string } | undefined> } }).commands?.commands;
    return known?.[id]?.name ?? id;
  }

  private check(parent: HTMLElement, label: string, on: boolean, cls: string, change: (on: boolean) => void): HTMLElement {
    const line = parent.createEl('label', { cls: `puc-setup-check ${cls}` });
    const box = line.createEl('input', { type: 'checkbox' });
    box.checked = on;
    box.addEventListener('change', () => {
      change(box.checked);
      this.foot();
    });
    line.createSpan({ text: label });
    return line;
  }

  private changes(parent: HTMLElement, list: readonly Change[], total: number, label: (name: string) => string = (x) => x) {
    const table = parent.createDiv({ cls: 'puc-setup-changes' });
    for (const c of list) {
      const row = table.createDiv({ cls: 'puc-setup-change' });
      row.createSpan({ cls: 'puc-setup-key', text: label(c.name) });
      const value = row.createSpan({ cls: 'puc-setup-values' });
      value.createSpan({ cls: 'puc-setup-old', text: c.from ?? t('setup.notSet') });
      value.appendText(' → ');
      value.createSpan({ text: c.to ?? t('setup.removed') });
    }
    if (total > list.length) table.createDiv({ cls: 'puc-note', text: t('setup.more', { count: total - list.length }) });
  }

  private section(root: HTMLElement, id: 'hotkeys' | 'appearance' | 'editor', title: string, list: readonly Change[], extra?: (box: HTMLElement) => void) {
    if (!list.length) return;
    const box = root.createDiv({ cls: `puc-setup-section puc-setup-${id}` });
    this.check(box, title, this.sections.has(id), 'puc-setup-head', (on) => (on ? this.sections.add(id) : this.sections.delete(id)));
    extra?.(box);
    const more = box.createEl('details');
    more.createEl('summary', { text: t('setup.see') });
    this.changes(more, list, list.length, id === 'hotkeys' ? (name) => this.command(name) : undefined);
  }

  private pluginsSection(root: HTMLElement, plan: Plan) {
    if (!plan.plugins.length) return;
    const box = root.createDiv({ cls: 'puc-setup-section puc-setup-plugins' });
    const list = createDiv({ cls: 'puc-setup-list' });
    this.check(box, t('setup.plugins', { count: plan.plugins.length }), this.sections.has('plugins'), 'puc-setup-head', (on) => {
      if (on) this.sections.add('plugins');
      else this.sections.delete('plugins');
      list.toggleClass('puc-setup-off', !on);
      list.toggleAttribute('inert', !on);
    });
    if (plan.plugins.length >= FILTER_FROM) {
      const filter = box.createEl('input', { type: 'search', cls: 'puc-setup-filter', attr: { placeholder: t('setup.filter'), 'aria-label': t('setup.filter') } });
      filter.addEventListener('input', () => {
        const want = filter.value.trim().toLowerCase();
        for (const group of list.findAll('.puc-setup-group')) {
          let shown = 0;
          for (const row of group.findAll('.puc-setup-plugin')) {
            const match = (row.dataset.name ?? '').includes(want);
            row.toggle(match);
            if (match) shown++;
          }
          group.toggle(shown > 0);
        }
      });
    }
    box.append(list);
    const look = (p: PluginItem) => p.turn === 'off' || (p.settingsOps.length > 0 && (!settingsAreSafe(p) || p.missing.length > 0));
    const groups: [string, (p: PluginItem) => boolean][] = [
      [t('setup.groupLook'), look],
      [t('setup.groupNew'), (p) => p.program === 'new'],
      [t('setup.groupUpdate'), (p) => p.program === 'update'],
      [t('setup.groupOther'), () => true],
    ];
    const rest = new Set(plan.plugins);
    const drawn = groups.map(([title, belongs]) => {
      const items = [...rest].filter(belongs);
      items.forEach((p) => rest.delete(p));
      return { title, items };
    });
    const several = drawn.filter((g) => g.items.length).length > 1;
    for (const { title, items } of drawn) {
      if (!items.length) continue;
      const group = list.createDiv({ cls: 'puc-setup-group' });
      if (several) group.createDiv({ cls: 'puc-setup-group-title', text: `${title} (${items.length})`, attr: { role: 'heading', 'aria-level': '3' } });
      for (const p of items) this.pluginRow(group, p);
    }
  }

  private pluginRow(list: HTMLElement, p: PluginItem) {
    const choice = this.plugins.get(p.id);
    if (!choice) return;
    const vault = this.name(this.to);
    const row = list.createDiv({ cls: 'puc-setup-plugin', attr: { 'data-id': p.id, 'data-name': `${p.name} ${p.id}`.toLowerCase() } });
    const what: string[] = [];
    if (p.program === 'new') what.push(t('setup.new', { version: p.version }));
    if (p.program === 'update') what.push(`${p.current || '?'} → ${p.version}`);
    if (p.program === 'newerHere') what.push(t('setup.newerHere', { vault, version: p.current }));
    if (p.program === 'linked') what.push(t('setup.linked'));
    if (p.turn === 'on') what.push(t('setup.turnsOn'));
    const hasPlugin = p.programOps.length > 0 || p.turn !== null;
    let settings: HTMLInputElement | null = null;
    const line = hasPlugin
      ? this.check(row, p.name, choice.plugin, 'puc-setup-name', (on) => {
          choice.plugin = on;
          // Its settings go with it. In a plugin the vault already has they can be ticked again alone.
          choice.settings = on && p.settingsOps.length > 0 && settingsAreSafe(p);
          if (!settings) return;
          settings.checked = choice.settings;
          settings.disabled = !on && !p.current;
        })
      : row.createDiv({ cls: 'puc-setup-check puc-setup-name' });
    if (!hasPlugin) line.createSpan({ text: p.name });
    if (what.length) line.createSpan({ cls: 'puc-ver', text: what.join(' · ') });
    if (p.turn === 'off') line.createSpan({ cls: 'puc-setup-warn', text: t('setup.turnsOff') });
    if (p.settingsOps.length) {
      const own = this.check(row, t('setup.settings', { count: p.settingsCount }), choice.settings, 'puc-setup-settings', (on) => (choice.settings = on));
      settings = own.querySelector('input');
      settings?.setAttribute('aria-label', `${p.name}: ${t('setup.settings', { count: p.settingsCount })}`);
      const why = (text: string) => row.createDiv({ cls: 'puc-note puc-setup-warn', text });
      if (p.syncs) why(t('setup.syncs'));
      else if (p.aboutNotes) why(t('setup.aboutNotes', { vault: this.name(this.from) }));
      else if (p.program === 'newerHere') why(t('setup.olderSettings', { version: p.version, vault }));
      if (p.missing.length && !p.aboutNotes) why(t('setup.missing', { vault, list: names(p.missing) }));
    }
    if (p.left.length) row.createDiv({ cls: 'puc-note', text: t('setup.left', { list: names(p.left) }) });
    if (p.settings.length) {
      const more = row.createEl('details');
      more.createEl('summary', { text: t('setup.see'), attr: { 'aria-label': `${p.name}: ${t('setup.see')}` } });
      this.changes(more, p.settings, p.settingsCount);
    }
  }

  /** What is ticked, in one line beside the button. */
  private summary(plan: Plan): string {
    const on = this.sections.has('plugins') ? plan.plugins.map((p) => ({ p, c: this.plugins.get(p.id) })) : [];
    const plugins = on.filter(({ p, c }) => c && ((c.plugin && (p.programOps.length || p.turn)) || c.settings)).length;
    return t('setup.summary', { plugins, settings: on.filter(({ c }) => c?.settings).length });
  }

  private foot() {
    const { footEl: root, plan } = this;
    if (!root || !plan) return;
    root.empty();
    const [from, to] = [this.name(this.from), this.name(this.to)];
    // Another window would write its own settings over the copy.
    const open = this.openElsewhere();
    const blocked = open !== null;
    if (open) root.createDiv({ cls: 'puc-note puc-setup-warn', attr: { role: 'alert' }, text: t('setup.isOpen', { vault: this.name(open.id) }) });
    else if (this.shared.length) root.createDiv({ cls: 'puc-note puc-setup-warn', text: t('setup.shared', { list: names(this.shared.map((v) => this.name(v.id))) }) });
    const last = this.copies[0];
    if (last) {
      const line = root.createDiv({ cls: 'puc-setup-undo' });
      const words = line.createDiv();
      words.createDiv({ text: t('setup.lastCopy', { source: last.source, date: new Date(last.at).toLocaleString() }) });
      words.createDiv({ cls: 'puc-note', text: t('setup.undoNote') });
      new ButtonComponent(line).setButtonText(t('setup.undo')).setDisabled(this.busy || blocked).onClick(() => void this.undo(last));
    }
    if (isSame(plan)) return;
    const actions = root.createDiv({ cls: 'puc-setup-actions' });
    const words = actions.createDiv();
    words.createDiv({ text: t('setup.direction', { from, to }) });
    if (plan.plugins.length) words.createDiv({ cls: 'puc-note', text: this.summary(plan) });
    new ButtonComponent(actions)
      .setButtonText(this.busy ? t('setup.copying') : t('setup.copy', { vault: to }))
      .setCta()
      .setDisabled(this.busy || blocked || isEmpty(workOf(plan, this.chosen)))
      .onClick(() => void this.copy());
  }

  private lock(on: boolean) {
    this.busy = on;
    this.bodyEl?.toggleClass('puc-setup-busy', on);
    this.showPick();
    this.foot();
  }

  /** A window that has the target's folder open and is not this one, if any. */
  private openElsewhere(): Vault | null {
    return [this.vault(this.to), ...this.shared].find((v) => v.id !== thisVault(this.app) && this.vault(v.id).open) ?? null;
  }

  private async run(work: (target: OpenedVault) => Promise<string>) {
    const { target } = this;
    if (this.busy || !target) return;
    // The other vault may have been opened meanwhile.
    this.vaults = listVaults();
    if (this.openElsewhere()) {
      this.foot();
      return;
    }
    let note = '';
    this.lock(true);
    try {
      note = await work(target);
    } catch (e) {
      note = e instanceof ChangedError ? t('setup.changed', { vault: this.name(this.to) }) : t('setup.failed', { reason: reasonOf(e) });
    }
    this.lock(false);
    // The window may have been closed while it wrote: the result is still told.
    if (!this.contentEl.isConnected) new Notice(note);
    else {
      await this.compare(note);
      this.statusEl?.focus();
    }
  }

  private copy(): Promise<void> {
    return this.run(async (target) => {
      const plan = this.plan;
      if (!plan) return '';
      const live = this.live;
      const [vault, source] = [this.name(this.to), this.name(this.from)];
      const type = plan.plugins.filter((p) => p.empty.length && p.settingsOps.length && this.sections.has('plugins') && this.plugins.get(p.id)?.settings);
      const { notStarted } = await applySetup(target.files, plan, this.chosen, source, new Date(), live ? liveVault(this.app, OWN_IDS) : null);
      const say = [t('setup.done', { vault, source })];
      if (!live) say.push(t('setup.doneClosed'));
      if (notStarted.length) say.push(t('setup.notStarted', { list: names(notStarted) }));
      if (type.length) say.push(t('setup.typeThere', { vault, list: names(type.map((p) => `${p.name} (${names(p.empty)})`)) }));
      return say.join(' ');
    });
  }

  private undo(copy: Copy): Promise<void> {
    return this.run(async (target) => {
      await undoCopy(target.files, copy, this.live ? liveVault(this.app, OWN_IDS) : null);
      return t('setup.undone', { vault: this.name(this.to) });
    });
  }
}
