import test from 'node:test';
import assert from 'node:assert/strict';

import { LOCALES, catalogOf, setLocale } from '../src/i18n.ts';
import { scorecardUrl } from '../src/inspect.ts';
import { ownerFlag, ownerLine, ownerNote, repoUrl } from '../src/owners-ui.ts';
import type { OwnerEvent, OwnerEventKind } from '../src/owners.ts';
import { healthConcerns, buildReports } from '../src/report.ts';
import { NO_HOLDS } from '../src/holds.ts';

const ev = (kind: OwnerEventKind): OwnerEvent => ({ id: 'p', kind, fromRepo: 'OfficerHalf/obsidian-collapse-all', toRepo: 'nathonius/obsidian-collapse-all', fromAuthor: 'OfficerHalf', toAuthor: 'Nathonius', at: Date.UTC(2026, 11, 1) });

// Words that claim a plugin is fine or checked. Update Radar states facts and never says that.
const CLAIMS = /\b(safe|secure|verified|trusted|seguro|segura|verificado|verificada|sicher|vérifié|vérifiée|sécurisé|fiable|confiável|verificada|безопасн\w*|проверенн\w*|доверенн\w*)\b|安全|安心|信頼|検証済|검증|안전|可信|已验证/i;

test('the owner texts state the facts: both accounts, both author names, the date, and no claim', () => {
  setLocale('en');
  const handed = ownerLine(ev('handed'));
  assert.match(handed, /OfficerHalf\/obsidian-collapse-all/);
  assert.match(handed, /nathonius\/obsidian-collapse-all/);
  assert.match(handed, /"OfficerHalf" to "Nathonius"/);
  assert.match(handed, /Update Radar saw this on/);
  assert.match(ownerNote(ev('handed')), /changed hands on .* from OfficerHalf\/obsidian-collapse-all to nathonius\/obsidian-collapse-all/);
  assert.equal(ownerFlag(ev('handed')), 'Changed hands');
  assert.equal(ownerFlag(ev('maintained')), 'Maintained again');
  assert.match(ownerLine(ev('maintained')), /Maintained again by nathonius,/);
  assert.equal(repoUrl('a/b'), 'https://github.com/a/b');
  assert.equal(scorecardUrl('update-radar'), 'https://community.obsidian.md/plugins/update-radar');
});

test('in all nine languages the new texts render, keep their facts and claim nothing', () => {
  for (const locale of LOCALES) {
    setLocale(locale);
    const cat = catalogOf(locale);
    for (const [key, text] of Object.entries(cat)) {
      if (/^(flag\.owner|owner\.|view\.scorecard|notice\.removedBeforeInstall)/.test(key)) assert.doesNotMatch(text, CLAIMS, `${locale}: ${key}`);
    }
    assert.doesNotMatch(cat['setting.minAgeDays.desc'], CLAIMS, `${locale}: minAgeDays`);
    for (const kind of ['moved', 'handed', 'archived', 'maintained'] as const) {
      const line = ownerLine(ev(kind));
      assert.ok(/nathonius/.test(line), `${locale} ${kind}: ${line}`);
      assert.ok(ownerFlag(ev(kind)).length > 0);
    }
    const handed = ownerLine(ev('handed'));
    assert.ok(handed.includes('OfficerHalf') && handed.includes('Nathonius'), `${locale}: ${handed}`);
    assert.ok(ownerNote(ev('handed')).includes('OfficerHalf/obsidian-collapse-all'), locale);
  }
  setLocale('en');
});

const NOW = Date.UTC(2026, 11, 21);
const plugin = { id: 'p', name: 'P', version: '1.0.0', dir: 'p' } as never;
const base = { installed: [plugin], directory: new Map([['p', { id: 'p', name: 'P', repo: 'nathonius/obsidian-collapse-all' }]]), removed: new Map(), updated: new Map(), remotes: new Map(), appVersion: '1.9.0', holds: NO_HOLDS, now: NOW };

test('a plugin with a recent owner change is listed in Plugin health, a changed-hands one before a plain move', () => {
  assert.deepEqual(healthConcerns(buildReports(base)), []);
  const moved = buildReports({ ...base, owners: new Map([['p', [ev('moved')]]]) });
  assert.equal(healthConcerns(moved).length, 1);
  assert.equal(moved[0].owner[0].kind, 'moved');
  const two = buildReports({
    ...base,
    installed: [plugin, { ...(plugin as object), id: 'a', name: 'A' } as never],
    owners: new Map([['p', [ev('moved')]], ['a', [{ ...ev('handed'), id: 'a' }]]]),
  });
  assert.deepEqual(healthConcerns(two).map((r) => r.plugin.id), ['a', 'p']);
});
