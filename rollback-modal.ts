import { FuzzySuggestModal, Modal, Setting, apiVersion } from 'obsidian';
import type { App } from 'obsidian';

import { t } from './src/i18n.ts';
import { isInstalledVersion, needsNewerApp, notesPreview, releaseChoices, selectAssets } from './src/rollback.ts';
import { SNOOZE_DAYS } from './src/holds.ts';
import type { ReleaseEntry } from './src/rollback.ts';

/** The plugin being rolled back. */
export interface Target {
  id: string;
  name: string;
  version: string;
  repo: string;
}

/** What the dialogs need from the plugin; keeps these files free of a circular import. */
export interface RollbackHost {
  app: App;
  includePrereleases: boolean;
  fetchJson(url: string): Promise<unknown>;
  fetchText(url: string): Promise<string>;
  installEarlier(target: Target, release: ReleaseEntry): Promise<boolean>;
  /** True when the rollback Pro tip may show now (it then counts as shown). */
  takeProTip(place: 'ur-rollback'): boolean;
  drawProTip(parent: HTMLElement, place: 'ur-rollback'): void;
}

const PARALLEL = 4;

/** Lists a plugin's GitHub releases and installs the one the user picks. */
export class VersionModal extends Modal {
  private releases: ReleaseEntry[] = [];
  /** Whether this dialog shows the Pro tip; decided once, when the list loads. */
  private tip = false;
  /** tag -> the minAppVersion in that release's manifest ('' = none, undefined = not read yet, null = could not be read). */
  private floors = new Map<string, string | null>();
  private busy = false;
  private closed = false;

  constructor(
    app: App,
    private readonly host: RollbackHost,
    private readonly target: Target,
  ) {
    super(app);
  }

  onOpen() {
    this.modalEl.addClass('puc-modal');
    this.setTitle(t('modal.title', { plugin: this.target.name }));
    this.contentEl.createDiv({ cls: 'puc-note', text: t('modal.loading') });
    void this.load();
  }

  onClose() {
    this.closed = true;
    this.contentEl.empty();
  }

  private async load() {
    try {
      const json = await this.host.fetchJson(`https://api.github.com/repos/${this.target.repo}/releases?per_page=100`);
      this.releases = releaseChoices(json, this.host.includePrereleases);
      this.tip = this.releases.length > 0 && this.host.takeProTip('ur-rollback');
    } catch (e) {
      this.message(t('modal.loadFailed', { reason: e instanceof Error ? e.message : String(e) }));
      return;
    }
    if (this.closed) return;
    if (!this.releases.length) {
      this.message(t('modal.noReleases'));
      return;
    }
    this.render();
    // Each release's manifest says which Obsidian it needs; read them a few at a time.
    const queue = this.releases.filter((r) => selectAssets(r, this.target.repo));
    const worker = async () => {
      for (let r = queue.shift(); r && !this.closed; r = queue.shift()) {
        const sel = selectAssets(r, this.target.repo);
        if (!sel) continue;
        try {
          const m = JSON.parse(await this.host.fetchText(sel.manifest.url)) as { minAppVersion?: unknown };
          this.floors.set(r.tag, typeof m.minAppVersion === 'string' ? m.minAppVersion : '');
        } catch {
          this.floors.set(r.tag, null);
        }
        this.render();
      }
    };
    await Promise.all(Array.from({ length: PARALLEL }, worker));
  }

  private message(text: string) {
    if (this.closed) return;
    this.contentEl.empty();
    this.contentEl.createDiv({ cls: 'puc-note', text });
  }

  private render() {
    if (this.closed) return;
    const root = this.contentEl;
    root.empty();
    root.createDiv({
      cls: 'puc-note',
      text: t('modal.intro', { version: this.target.version }),
    });
    if (this.tip) this.host.drawProTip(root, 'ur-rollback');
    const list = root.createDiv({ cls: 'puc-versions' });
    for (const r of this.releases) {
      const sel = selectAssets(r, this.target.repo);
      const floor = this.floors.get(r.tag);
      const tooNew = !!floor && needsNewerApp(floor, apiVersion);
      const installed = isInstalledVersion(r.version, this.target.version);
      const row = list.createDiv({ cls: 'puc-version' });
      row.toggleClass('puc-dim', tooNew || !sel);
      const line = row.createDiv({ cls: 'puc-line' });
      line.createSpan({ cls: 'puc-name', text: r.version });
      if (r.prerelease) line.createSpan({ cls: 'puc-flag', text: t('modal.prerelease') });
      if (installed) line.createSpan({ cls: 'puc-flag puc-flag-installed', text: t('modal.installed') });
      if (r.published) line.createSpan({ cls: 'puc-ver', text: new Date(r.published).toLocaleDateString() });
      const actions = line.createDiv({ cls: 'puc-actions' });
      const btn = actions.createEl('button', { text: t('modal.install') });
      btn.disabled = this.busy || installed || tooNew || !sel;
      btn.addEventListener('click', () => void this.install(r));
      const preview = notesPreview(r.body);
      if (preview) row.createDiv({ cls: 'puc-note', text: preview });
      if (!sel) row.createDiv({ cls: 'puc-note', text: t('modal.noFiles') });
      else if (tooNew) row.createDiv({ cls: 'puc-note', text: t('modal.needs', { required: floor ?? '', current: apiVersion }) });
    }
  }

  private async install(release: ReleaseEntry) {
    if (this.busy) return;
    this.busy = true;
    this.render();
    const ok = await this.host.installEarlier(this.target, release);
    this.busy = false;
    if (ok) this.close();
    else this.render();
  }
}

/** Picks one of the plugins that can be rolled back, then opens its version list. */
export class PluginPicker extends FuzzySuggestModal<Target> {
  constructor(
    app: App,
    private readonly host: RollbackHost,
    private readonly targets: Target[],
  ) {
    super(app);
    this.setPlaceholder(t('modal.pickPlugin'));
  }
  getItems() {
    return this.targets;
  }
  getItemText(t: Target) {
    return `${t.name} (${t.version})`;
  }
  onChooseItem(t: Target) {
    new VersionModal(this.app, this.host, t).open();
  }
}


/** What the snooze pickers need from the plugin. */
export interface SnoozeHost {
  snooze(id: string, days: number): Promise<void>;
}

const snoozeLabel = (n: number) => (n === 1 ? t('option.days.one') : t('option.days.other', { count: n }));

/** The `snooze-plugin` command: choose a plugin, then for how long. */
export class SnoozePicker extends FuzzySuggestModal<Target> {
  constructor(
    app: App,
    private readonly host: SnoozeHost,
    private readonly targets: Target[],
  ) {
    super(app);
    this.setPlaceholder(t('modal.pickSnooze'));
  }
  getItems() {
    return this.targets;
  }
  getItemText(item: Target) {
    return `${item.name} (${item.version})`;
  }
  onChooseItem(item: Target) {
    new SnoozeDaysPicker(this.app, this.host, item).open();
  }
}

class SnoozeDaysPicker extends FuzzySuggestModal<number> {
  constructor(
    app: App,
    private readonly host: SnoozeHost,
    private readonly target: Target,
  ) {
    super(app);
    this.setPlaceholder(t('modal.pickSnoozeDays'));
  }
  getItems() {
    return [...SNOOZE_DAYS];
  }
  getItemText(days: number) {
    return snoozeLabel(days);
  }
  onChooseItem(days: number) {
    void this.host.snooze(this.target.id, days);
  }
}

/**
 * Asks before another plugin's request to install a plugin goes through: which plugin and version,
 * and from which repository. Resolves true only on "Install"; closing the window or Cancel is false.
 */
export class InstallRequestModal extends Modal {
  private answer: (ok: boolean) => void = () => {};
  private answered = false;

  constructor(
    app: App,
    private readonly what: { plugin: string; version: string; repo: string },
  ) {
    super(app);
  }

  /** Opens the window and waits for the answer. */
  ask(): Promise<boolean> {
    return new Promise((resolve) => {
      this.answer = resolve;
      this.open();
    });
  }

  private finish(ok: boolean) {
    if (this.answered) return;
    this.answered = true;
    this.answer(ok);
    this.close();
  }

  onOpen() {
    this.modalEl.addClass('puc-modal');
    this.setTitle(t('installRequest.title'));
    this.contentEl.createEl('p', { text: t('installRequest.body', this.what) });
    new Setting(this.contentEl)
      .addButton((b) => b.setButtonText(t('installRequest.go')).setCta().onClick(() => this.finish(true)))
      .addButton((b) => b.setButtonText(t('installRequest.cancel')).onClick(() => this.finish(false)));
  }

  onClose() {
    this.contentEl.empty();
    if (!this.answered) {
      this.answered = true;
      this.answer(false);
    }
  }
}

/** One update that gains capabilities: its name, version and the lines to show. */
export interface ConfirmItem {
  plugin: string;
  version: string;
  lines: string[];
  /** Said above the lines when the plugin's directory entry changed hands lately; '' for nothing. */
  note?: string;
}

/**
 * Asked before Update or Update all installs something that gains capabilities. Lists them as hints,
 * never as a verdict. Resolves true only on "Update anyway"; closing the window or Cancel is false.
 */
export class CapabilityConfirmModal extends Modal {
  private answer: (ok: boolean) => void = () => {};
  private answered = false;

  constructor(
    app: App,
    private readonly items: ConfirmItem[],
    private readonly total: number,
  ) {
    super(app);
  }

  ask(): Promise<boolean> {
    return new Promise((resolve) => {
      this.answer = resolve;
      this.open();
    });
  }

  private finish(ok: boolean) {
    if (this.answered) return;
    this.answered = true;
    this.answer(ok);
    this.close();
  }

  onOpen() {
    this.modalEl.addClass('puc-modal');
    this.setTitle(t('confirm.title'));
    if (this.total > this.items.length) this.contentEl.createEl('p', { text: t('confirm.bulk', { count: this.items.length, total: this.total }) });
    for (const item of this.items) {
      if (item.note) this.contentEl.createEl('p', { cls: 'puc-owner-warn', text: item.note });
      this.contentEl.createEl('p', { text: t('confirm.body', { plugin: item.plugin, version: item.version }) });
      const list = this.contentEl.createEl('ul', { cls: 'puc-gains' });
      for (const line of item.lines) list.createEl('li', { text: line });
    }
    this.contentEl.createDiv({ cls: 'puc-note', text: t('confirm.hint') });
    new Setting(this.contentEl)
      .addButton((b) => b.setButtonText(t('confirm.go')).setWarning().onClick(() => this.finish(true)))
      .addButton((b) => b.setButtonText(t('confirm.cancel')).setCta().onClick(() => this.finish(false)));
  }

  onClose() {
    this.contentEl.empty();
    if (!this.answered) {
      this.answered = true;
      this.answer(false);
    }
  }
}
