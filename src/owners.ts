// Who publishes each installed plugin, as the directory says. The directory lists a GitHub
// `owner/name` and an author name for every plugin; Update Radar remembers both the first time
// it sees a plugin and compares them at every directory read. No request of its own: it only
// looks at what `community-plugins.json` already gave. Pure, so it is tested without Obsidian.
//
// What it states are facts with links: "the entry moved from A/x to B/x" and whether the author
// name changed. It never says what that means for the plugin.

export type OwnerEventKind = 'moved' | 'handed' | 'archived' | 'maintained';

/**
 * - `moved`: the repository's account changed and the author name did not.
 * - `handed`: the account changed and so did the author name ("changed hands").
 * - `archived`: the new account is an archive account (its name has "archive" in it).
 * - `maintained`: after `archived`, the repository left the archive or got a new release.
 */
export interface OwnerEvent {
  id: string;
  kind: OwnerEventKind;
  fromRepo: string;
  toRepo: string;
  fromAuthor: string;
  toAuthor: string;
  /** When Update Radar saw it (ms epoch). */
  at: number;
}

export interface OwnerSeen {
  repo: string;
  author: string;
  /** When Update Radar first saw this plugin in the directory (ms epoch). */
  since: number;
}

export interface OwnerState {
  seen: Record<string, OwnerSeen>;
  events: OwnerEvent[];
}

export const EMPTY_OWNERS: OwnerState = { seen: {}, events: [] };

/** How long an event stays on the list. */
export const OWNER_WINDOW_DAYS = 90;
const DAY_MS = 86_400_000;

const KINDS: readonly OwnerEventKind[] = ['moved', 'handed', 'archived', 'maintained'];

/** The GitHub account of an `owner/name`, lower case. */
export const accountOf = (repo: string): string => repo.split('/')[0]?.toLowerCase() ?? '';

/** An account whose name says it is an archive: `community-archive` and the like. */
export const isArchiveAccount = (account: string): boolean => account.toLowerCase().includes('archive');

const names = (author: string): string[] =>
  author
    .toLowerCase()
    .split(/,|&|;|\band\b|\+/)
    .map((n) => n.replace(/[^\p{L}\p{N}]/gu, ''))
    .filter(Boolean);

/**
 * Whether two author names can be the same people: equal, one list holding the other's names
 * ("Chris Kerr" and "Chris Kerr, Erika Rice Scherpelz"), or one text mentioning the other
 * ("mnaoumov (created by RainCat1998)"). Spaces, dashes and case do not count ("martindampier" and
 * "martin-dampier"). An empty name is unknown and counts as the same, so
 * that a missing field never turns a move into a hand-over.
 */
export function sameAuthor(a: string, b: string): boolean {
  const x = names(a);
  const y = names(b);
  if (!x.length || !y.length) return true;
  if (x.every((n) => y.includes(n)) || y.every((n) => x.includes(n))) return true;
  const joinedX = x.join('|');
  const joinedY = y.join('|');
  const mentions = (long: string, short: string) => short.length >= 4 && long.includes(short);
  return x.some((n) => mentions(joinedY, n)) || y.some((n) => mentions(joinedX, n));
}

/** What changed between two readings of the same plugin, or null when its account is the same. */
export function classifyOwnerChange(prev: { repo: string; author: string }, now: { repo: string; author: string }): OwnerEventKind | null {
  const before = accountOf(prev.repo);
  const after = accountOf(now.repo);
  if (!before || !after || before === after) return null;
  if (isArchiveAccount(after)) return 'archived';
  if (isArchiveAccount(before)) return 'maintained';
  return sameAuthor(prev.author, now.author) ? 'moved' : 'handed';
}

export interface OwnerListing {
  repo: string;
  author: string;
}

/**
 * Compares today's directory entries of the installed plugins with what was seen before.
 * The first reading of a plugin only records it: no event. Returns the same object when
 * nothing changed. `updated` is the ms timestamp of each plugin's last release.
 */
export function observeOwners(
  state: OwnerState,
  listings: ReadonlyMap<string, OwnerListing>,
  updated: ReadonlyMap<string, number>,
  installed: ReadonlySet<string>,
  now: number,
): OwnerState {
  const seen: Record<string, OwnerSeen> = {};
  const events = state.events.filter((e) => installed.has(e.id) && now - e.at < OWNER_WINDOW_DAYS * DAY_MS);
  let changed = events.length !== state.events.length;
  for (const id of installed) {
    const prev = state.seen[id];
    const cur = listings.get(id);
    if (!cur || !cur.repo) {
      if (prev) seen[id] = prev;
      continue;
    }
    if (!prev) {
      seen[id] = { repo: cur.repo, author: cur.author, since: now };
      changed = true;
      continue;
    }
    const kind = classifyOwnerChange(prev, cur);
    if (kind) {
      events.push({ id, kind, fromRepo: prev.repo, toRepo: cur.repo, fromAuthor: prev.author, toAuthor: cur.author, at: now });
      changed = true;
    } else {
      // A release after the move to an archive: somebody is looking after it again.
      const last = [...events].reverse().find((e) => e.id === id);
      const release = updated.get(id);
      if (last?.kind === 'archived' && release !== undefined && release > last.at) {
        events.push({ id, kind: 'maintained', fromRepo: cur.repo, toRepo: cur.repo, fromAuthor: cur.author, toAuthor: cur.author, at: now });
        changed = true;
      }
    }
    seen[id] = prev.repo === cur.repo && prev.author === cur.author ? prev : { repo: cur.repo, author: cur.author, since: prev.since };
    if (seen[id] !== prev) changed = true;
  }
  if (Object.keys(seen).length !== Object.keys(state.seen).length) changed = true;
  return changed ? { seen, events } : state;
}

/**
 * The events of one plugin inside the window, newest first. An `archived` event that a later
 * `maintained` one replaces is left out.
 */
export function recentOwnerEvents(state: OwnerState, id: string, now: number): OwnerEvent[] {
  const mine = state.events.filter((e) => e.id === id && now - e.at < OWNER_WINDOW_DAYS * DAY_MS).sort((a, b) => b.at - a.at);
  const newestMaintained = mine.find((e) => e.kind === 'maintained');
  return mine.filter((e) => !(e.kind === 'archived' && newestMaintained && newestMaintained.at >= e.at));
}

/** The recent `handed` event, if any: the one the update row and the dialog speak of. */
export const handedEvent = (events: readonly OwnerEvent[]): OwnerEvent | null => events.find((e) => e.kind === 'handed') ?? null;

/** Whole days since an event, never negative. */
export const daysSince = (e: OwnerEvent, now: number): number => Math.max(0, Math.floor((now - e.at) / DAY_MS));

/** Events that need a second look (not the grey ones). */
export const isWarning = (e: OwnerEvent): boolean => e.kind === 'handed' || e.kind === 'archived';

/** Saved owner state from `data.json`; anything of the wrong shape is dropped, never thrown on. */
export function parseOwners(value: unknown, now: number): OwnerState {
  if (typeof value !== 'object' || value === null) return EMPTY_OWNERS;
  const raw = value as { seen?: unknown; events?: unknown };
  const seen: Record<string, OwnerSeen> = {};
  if (typeof raw.seen === 'object' && raw.seen !== null && !Array.isArray(raw.seen)) {
    for (const [id, v] of Object.entries(raw.seen as Record<string, unknown>)) {
      const s = v as Partial<OwnerSeen> | null;
      if (s && typeof s.repo === 'string' && s.repo && typeof s.author === 'string' && typeof s.since === 'number' && Number.isFinite(s.since)) seen[id] = { repo: s.repo, author: s.author, since: s.since };
    }
  }
  const events: OwnerEvent[] = [];
  if (Array.isArray(raw.events)) {
    for (const v of raw.events as unknown[]) {
      const e = v as Partial<OwnerEvent> | null;
      if (!e || typeof e.id !== 'string' || !KINDS.includes(e.kind as OwnerEventKind)) continue;
      if (typeof e.fromRepo !== 'string' || typeof e.toRepo !== 'string' || typeof e.fromAuthor !== 'string' || typeof e.toAuthor !== 'string') continue;
      if (typeof e.at !== 'number' || !Number.isFinite(e.at) || now - e.at >= OWNER_WINDOW_DAYS * DAY_MS) continue;
      events.push({ id: e.id, kind: e.kind as OwnerEventKind, fromRepo: e.fromRepo, toRepo: e.toRepo, fromAuthor: e.fromAuthor, toAuthor: e.toAuthor, at: e.at });
    }
  }
  return { seen, events };
}
