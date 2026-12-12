// The author's other plugins, listed in Update Radar's own view (see `moreSection` in view.ts).
// A fixed list (`more-all.ts`, generated from obsidian-dev's plugins.json): nothing is loaded from the
// internet and nothing is installed. A button only opens the plugin's page in Obsidian, on a click.
import { ALL_PLUGINS } from './more-all.ts';
import { moreUrl } from './more-link.ts';
import type { MorePick } from './more-link.ts';

/** The plugins of the list that are not in `installed`. */
export function notInstalled(installed: ReadonlySet<string>, all: readonly MorePick[] = ALL_PLUGINS): MorePick[] {
	return all.filter((p) => !installed.has(p.id));
}

/** Opens a listed plugin's page in Obsidian. Called only from a click handler. */
export function openHub(id: string): void {
	if (ALL_PLUGINS.some((p) => p.id === id)) window.open(moreUrl(id));
}
