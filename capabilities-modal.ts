// The "What each plugin can do" window: a table of installed plugins by capability, with a filter,
// "since version X" on each capability, and a button that saves the table as a note.
import { Modal, Setting } from 'obsidian';
import type { App } from 'obsidian';

import { counts, rows, toMarkdown } from './src/capabilities.ts';
import type { CapabilityHistory, NoteText, Since } from './src/capabilities.ts';
import { CAPABILITIES } from './src/inspect.ts';
import type { Capability } from './src/inspect.ts';
import { t } from './src/i18n.ts';

export interface CapabilitiesHost {
  installed(): { id: string; name: string; version: string }[];
  history(): CapabilityHistory;
  /** True while the background read runs. */
  scanning(): boolean;
  /** False when the setting is off. */
  tracking(): boolean;
  /** Writes the note and opens it. */
  saveNote(markdown: string): Promise<void>;
  /** The window was closed. */
  closed(): void;
}

type Filter = Capability | 'all' | 'none';

/** Today's local date as YYYY-MM-DD. */
function today(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export const capLabel = (c: Capability): string => t(`capl.${c}` as const);
export const sinceText = (s: Since): string => (s.baseline ? t('caps.atLeast', { version: s.version }) : t('caps.since', { version: s.version }));

export function noteText(): NoteText {
  return {
    title: t('caps.title'),
    intro: t('caps.intro'),
    plugin: t('caps.col.plugin'),
    version: t('caps.col.version'),
    can: t('caps.col.can'),
    nothing: t('caps.nothing'),
    pending: t('caps.pending'),
    label: capLabel,
    since: sinceText,
  };
}

export class CapabilitiesModal extends Modal {
  private filter: Filter = 'all';
  private bodyEl: HTMLElement | null = null;

  constructor(
    app: App,
    private readonly host: CapabilitiesHost,
  ) {
    super(app);
  }

  onOpen() {
    this.modalEl.addClass('puc-modal', 'puc-caps-modal');
    this.setTitle(t('caps.title'));
    this.contentEl.createEl('p', { cls: 'puc-note', text: t('caps.intro') });
    new Setting(this.contentEl)
      .addDropdown((d) => {
        d.addOption('all', t('caps.filter.all'));
        for (const c of CAPABILITIES) d.addOption(c, capLabel(c));
        d.addOption('none', t('caps.nothing'));
        d.setValue(this.filter).onChange((v) => {
          this.filter = v as Filter;
          this.render();
        });
      })
      .addButton((b) =>
        b
          .setButtonText(t('caps.save'))
          .setCta()
          .onClick(() => void this.host.saveNote(toMarkdown(this.list(), noteText(), today()))),
      );
    this.bodyEl = this.contentEl.createDiv();
    this.render();
  }

  private list() {
    return rows(this.host.installed(), this.host.history(), this.filter);
  }

  /** Draws the table again; called by the plugin when a background read finishes. */
  render() {
    const body = this.bodyEl;
    if (!body) return;
    body.empty();
    if (!this.host.tracking()) body.createEl('p', { cls: 'puc-note', text: t('caps.off') });
    else if (this.host.scanning()) body.createEl('p', { cls: 'puc-note', text: t('caps.scanning') });
    const all = rows(this.host.installed(), this.host.history(), 'all');
    const n = counts(all);
    body.createEl('p', { cls: 'puc-meta', text: CAPABILITIES.filter((c) => n[c]).map((c) => `${capLabel(c)}: ${n[c]}`).join(' · ') || t('caps.count', { count: all.length }) });
    const list = this.list();
    if (!list.length) {
      body.createEl('p', { text: t('caps.empty') });
      return;
    }
    const table = body.createDiv({ cls: 'puc-caps-wrap' }).createEl('table', { cls: 'puc-caps' });
    const head = table.createEl('thead').createEl('tr');
    for (const h of [t('caps.col.plugin'), t('caps.col.version'), t('caps.col.can')]) head.createEl('th', { text: h });
    const tbody = table.createEl('tbody');
    for (const r of list) {
      const tr = tbody.createEl('tr');
      tr.createEl('td', { cls: 'puc-name', text: r.name });
      tr.createEl('td', { cls: 'puc-ver', text: r.version });
      const td = tr.createEl('td');
      if (r.pending) td.createSpan({ cls: 'puc-note', text: t('caps.pending') });
      else if (!r.capabilities.length) td.createSpan({ cls: 'puc-note', text: t('caps.nothing') });
      const flags = td.createDiv({ cls: 'puc-flags' });
      for (const c of r.capabilities) {
        const flag = flags.createSpan({ cls: 'puc-flag', text: capLabel(c) });
        const since = r.since[c];
        if (since) flag.createSpan({ cls: 'puc-since', text: ` · ${sinceText(since)}` });
      }
    }
  }

  onClose() {
    this.bodyEl = null;
    this.contentEl.empty();
    this.host.closed();
  }
}
