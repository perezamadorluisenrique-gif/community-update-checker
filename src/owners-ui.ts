// What the update view says about a change of owner (see owners.ts). Pure: the texts come from the
// locale files and the view only draws them. Facts with links, never a verdict: nothing here says
// whether a plugin is good or bad, only which account the directory entry pointed to before and now.
import { t } from './i18n.ts';
import type { OwnerEvent, OwnerEventKind } from './owners.ts';

const FLAGS: Record<OwnerEventKind, 'flag.owner.moved' | 'flag.owner.handed' | 'flag.owner.archived' | 'flag.owner.maintained'> = {
  moved: 'flag.owner.moved',
  handed: 'flag.owner.handed',
  archived: 'flag.owner.archived',
  maintained: 'flag.owner.maintained',
};

/** The short label next to a plugin's name in Plugin health. */
export const ownerFlag = (e: OwnerEvent): string => t(FLAGS[e.kind]);

/** The sentence under the label: what the directory entry pointed to before and now, then when it was seen. */
export function ownerLine(e: OwnerEvent): string {
  const date = new Date(e.at).toLocaleDateString();
  const what =
    e.kind === 'moved'
      ? t('owner.line.moved', { from: e.fromRepo, to: e.toRepo })
      : e.kind === 'handed'
        ? t('owner.line.handed', { from: e.fromRepo, to: e.toRepo, authorFrom: e.fromAuthor || '?', authorTo: e.toAuthor || '?' })
        : e.kind === 'archived'
          ? t('owner.line.archived', { from: e.fromRepo, to: e.toRepo })
          : t('owner.line.maintained', { account: e.toRepo.split('/')[0] });
  return `${what} ${t('owner.seen', { date })}`;
}

/** The warning on an update row and in the confirmation: the entry changed hands, with what changed. */
export const ownerNote = (e: OwnerEvent): string =>
  t('owner.update', { date: new Date(e.at).toLocaleDateString(), from: e.fromRepo, to: e.toRepo, authorFrom: e.fromAuthor || '?', authorTo: e.toAuthor || '?' });

/** Where each repository can be read, for the two links under the line. Plain GitHub addresses. */
export const repoUrl = (repo: string): string => `https://github.com/${repo}`;
