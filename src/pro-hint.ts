// Update Radar's own Pro tip. One fixed line of text, bundled with the plugin and shown only inside
// Update Radar's own view or dialog, next to the action a paid companion extends. Obsidian's developer
// policies allow static notes in a plugin's own interface when the README says so, and forbid dynamic ads
// and client-side telemetry, so this file:
// - makes no network request and counts nothing; it only remembers when each place last showed its tip;
// - shows each place's tip at most once every 14 days;
// - gives the line a "Don't show again" button, and a setting turns every tip off for good;
// - opens the public Pro page with `?ref=<place>` from "Learn more".
// It never imports `obsidian`, so it runs under plain Node in the tests.

const FOURTEEN_DAYS = 14 * 24 * 60 * 60 * 1000;

/** How long a place waits before it may show its tip again. */
export const HINT_EVERY_MS = FOURTEEN_DAYS;

/** The public Pro pages (they work even while the shop is closed). */
export const PRO_PAGES = 'https://perezamadorluisenrique-gif.github.io/pro/';

/** The two fields Update Radar keeps in its settings for tips. */
export interface HintSettings {
	/** "Show Pro tips". On unless the user turned it off. */
	proHints: boolean;
	/** Place -> ms timestamp of the last time it showed its tip. */
	proHintShown: Record<string, number>;
}

export const HINT_DEFAULTS: Readonly<HintSettings> = Object.freeze({ proHints: true, proHintShown: Object.freeze({}) });

/** Lowercase words joined by single dashes: the only shape allowed for a page or a place. */
const isSlug = (value: string): boolean => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(value);

/** Settings from saved data of any shape (missing, from an older version, or edited by hand). */
export function cleanHintSettings(raw: { proHints?: unknown; proHintShown?: unknown } | null | undefined): HintSettings {
	const proHintShown: Record<string, number> = {};
	const saved = raw?.proHintShown;
	if (typeof saved === 'object' && saved !== null && !Array.isArray(saved)) {
		for (const [place, at] of Object.entries(saved)) {
			if (isSlug(place) && typeof at === 'number' && Number.isFinite(at) && at > 0) proHintShown[place] = at;
		}
	}
	return { proHints: raw?.proHints !== false, proHintShown };
}

/** Whether `place` may show its tip at `now`: tips on, valid place, and none shown in the last 14 days. */
export function hintDue(settings: HintSettings, place: string, now: number = Date.now()): boolean {
	if (!settings.proHints || !isSlug(place)) return false;
	const last = settings.proHintShown[place] ?? 0;
	// A saved time after `now` means the clock was wrong once; treat it as long ago so the tip never sticks.
	return last > now ? true : now - last >= HINT_EVERY_MS;
}

/** The settings once `place` has shown its tip. */
export function markHintShown(settings: HintSettings, place: string, now: number = Date.now()): HintSettings {
	return { proHints: settings.proHints, proHintShown: { ...settings.proHintShown, [place]: now } };
}

/** The settings after the user pressed "Don't show again". */
export function hintsOff(settings: HintSettings): HintSettings {
	return { proHints: false, proHintShown: { ...settings.proHintShown } };
}

/** Public page of one Pro (`update-radar`...) with the place as `ref`. */
export function hintUrl(page: string, place: string): string {
	if (!isSlug(page) || !isSlug(place)) throw new Error(`Bad Pro page or place: ${page} ${place}`);
	return `${PRO_PAGES}${page}/?ref=${place}`;
}

/** The words of one tip, taken from the plugin's own translations. */
export interface HintText {
	/** The tip: one or two sentences. */
	line: string;
	/** Label of the button that opens the Pro page. */
	more: string;
	/** Label of the button that turns every tip off. */
	off: string;
}

/**
 * Adds the tip as the last child of `parent` and returns it. "Don't show again" removes the line and calls
 * `onOff`, which saves `hintsOff(...)`. `open` defaults to `window.open`, which Obsidian sends to the browser.
 */
export function renderHint(
	parent: HTMLElement,
	text: HintText,
	url: string,
	onOff: () => unknown,
	open: (url: string) => unknown = (target) => window.open(target),
): HTMLElement {
	const box = parent.createDiv({ cls: 'siulved-pro-hint' });
	box.setAttr('role', 'note');
	box.createSpan({ cls: 'siulved-pro-hint-text', text: text.line });
	const buttons = box.createDiv({ cls: 'siulved-pro-hint-actions' });
	buttons.createEl('button', { text: text.more, cls: 'siulved-pro-hint-more' }).addEventListener('click', () => {
		void open(url);
	});
	buttons.createEl('button', { text: text.off, cls: 'siulved-pro-hint-off' }).addEventListener('click', () => {
		box.remove();
		void onOff();
	});
	return box;
}
