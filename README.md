# Update Radar

Updating your plugins shouldn't feel like a gamble. See what changes first, and if an update breaks something, go back in one click.

[![Install free](https://raw.githubusercontent.com/perezamadorluisenrique-gif/community-update-checker/main/docs/install-free.svg)](https://obsidian.md/plugins?id=update-radar)

![Three plugins waiting for an update; the release notes of one are opened, it is updated, and one click on "Go back" restores the version it had](https://raw.githubusercontent.com/perezamadorluisenrique-gif/community-update-checker/main/docs/cover.gif)

Free and open source, on desktop and mobile. Checks plugins and themes in the background, spots the abandoned ones, and copies your setup from one vault to another.

## Update Radar Pro: your plugins, back to a day that worked

[![Time Machine: a line of days with a button to put all plugins back to the versions of December 19](https://raw.githubusercontent.com/perezamadorluisenrique-gif/community-update-checker/main/docs/pro.png)](https://plugins.bolsterfy.com/plugins/update-radar-pro?ref=readme-update-radar)

- **Time Machine.** Restore points saved from the day you install it. Pick one from when everything worked and your plugins go back to it.
- **Undo a whole update session**, choosing which plugins go back and which stay.
- **Safe start.** If an update breaks the next start of Obsidian, it offers to go back.

[![See Update Radar Pro](https://raw.githubusercontent.com/perezamadorluisenrique-gif/community-update-checker/main/docs/see-pro.svg)](https://plugins.bolsterfy.com/plugins/update-radar-pro?ref=readme-update-radar)

**$24, one-time payment.** No subscription: it is yours to keep on up to 3 devices, with a year of updates. For Obsidian on a computer. It adds to the free plugin, so install that one first.

## What it does

Checks your installed community plugins and themes for updates in the background, shows what changed, lets you undo an update in one click, and tells you which plugins look abandoned. A successor to Plugin Update Tracker, which has not had a release in over a year.

**Three things, inside your vault, where the plugins are installed:**

1. **See what changes.** Before an update: release notes, and what the new files start doing (web requests, files outside the vault, other programs).
2. **Know who publishes it.** When the directory entry of a plugin you have installed moves to another account, the author name changes, or it moves to an archive account, Update Radar says so, with both addresses.
3. **Go back.** One click puts back the version you had.

Obsidian already reviews every release; this does not replace that. It adds what the app does not do on your side (state of the directory in December 2026; [The future of Obsidian plugins](https://obsidian.md/blog/future-of-plugins/), [Plugin security](https://obsidian.md/help/plugin-security) and [Community directory](https://obsidian.md/help/community-directory)):

| Obsidian does | Update Radar adds |
|---|---|
| Reviews every release automatically; one that fails leaves the search within 24 hours. Every plugin has a Health and a Review page. | A link to that page on every row (**Obsidian's scorecard**). |
| Updating is a manual click. | The comparison with the installed version, a warning if the entry changed hands lately, and an optional wait (one day on a new install). |
| Does not warn about a change of owner. | **Who publishes it**: the account behind each installed plugin's directory entry, the author name, and the changes of either in the last 90 days. |
| Installs the version the directory serves. | **Go back** to the version you had, or to any earlier release. |
| Lists your plugins. | **What each plugin can do**, per installed version, kept on your computer. |

![The Plugin updates view listing four plugins with installed and available versions, release notes opened for one of them, and a plugin health section with a "No release in 2+ years" flag](https://raw.githubusercontent.com/perezamadorluisenrique-gif/community-update-checker/main/docs/update-view.png)

For a plugin with no release in two years, or one the directory removed, the health section also lists up to three **active alternatives**: plugins of the directory that do a similar job and were released in the last year, any author. It is worked out on your computer from the directory files Update Radar already reads, with no extra request, and is a hint to look at, not a verdict.

![Plugin health rows with active alternatives under each plugin with no release in two years](https://raw.githubusercontent.com/perezamadorluisenrique-gif/community-update-checker/main/docs/active-alternatives.png)

To see which plugins slow down Obsidian's start, use Obsidian's own measurement (1.15 and later): Settings > About > "Notify if startup takes longer than expected" > Check now.

Formerly "Plugin Update Checker" and, briefly, "Community Update Checker"; renamed because the directory does not allow the word "plugin" in a name and the second name was already taken by an earlier submission.

Obsidian only looks for plugin updates when you open **Settings → Community plugins → Check for updates**. This plugin does it for you, every few hours, and puts the answer in the status bar.

## What you get

- **Updates in the status bar.** "3 plugin updates", hidden when there are none. Click it to open the list.
- **A list of what changed.** Each row shows the installed version, the new one, and, when you open **Release notes**, the notes from the plugin's GitHub release, rendered as Markdown.
- **Notes for every skipped version.** Several versions behind? **Release notes** shows each release between yours and the newest (up to 10), not just the last one.
- **Update one or all.** The same installer Obsidian uses; enabled plugins are reloaded afterwards.
- **Ignore this version.** Skips exactly that version; the next release shows up again. **Stop ignoring** brings it back.
- **Snooze a plugin.** Hide every update of one plugin for 1, 7, 30 or 90 days, from its row, its right-click menu or the **Snooze updates of a plugin** command. It comes back on its own, or use **Unsnooze**. Health warnings still show.
- **Wait before offering an update.** Optional: list a new release under **Waiting** until Update Radar has seen it for 1, 3, 7, 14 or 30 days. **Update now** skips the wait; a newer release restarts it.
- **Undo an update in one click.** After you update a plugin, the notice that says it was updated has a **Go back to 1.2.3** button that puts back the version you had. For 30 days, while that update is still installed, the list shows the plugin under **Updated recently** with the same button (and in its right-click menu). It downloads that version from the plugin's GitHub release, exactly as **Install an earlier version** below does, and then stops offering the version you left. After **Update all** the notices carry no button, so the screen does not fill up; use **Updated recently** instead.
- **Go back to an earlier version.** An update broke something? Right-click a plugin in the list, use the history button on an update row, open **Install an earlier version** at the bottom of the list, or run the command of the same name. You see the plugin's releases (up to 30) with version, date and the start of the notes; the installed one is marked, and a version that needs a newer Obsidian than yours is greyed out. Update Radar then stops offering the version you went back from.
- **Held by rules.** If another plugin holds an update back (see **Extension API**), it is listed under **Held by rules** with who holds it and why. **Update now** installs it anyway.
- **Compatibility.** An update that needs a newer Obsidian than yours is listed apart, with the version it needs, and is never offered.
- **Theme updates.** Community themes installed in the vault are checked too, the same way Obsidian's own **Settings → Appearance → Themes → Check for updates** does, and listed in their own **Theme updates** section with **Update** or **Update all themes**. Updating downloads the new `theme.css` and `manifest.json` first and only then replaces them (the old files are put back if writing fails); the theme in use is applied again at once. **Ignore this version**, **Snooze** and **Wait before offering an update** work for themes as they do for plugins. A theme that needs a newer Obsidian than yours is listed with the version it needs; if an older release of it still supports your Obsidian (the theme's `versions.json`), that one is offered instead, as Obsidian does. Turn it off with **Check themes too**.
- **What each plugin can do.** The **Show what each plugin can do** command lists every installed plugin with what its code can do (web requests, files outside the vault, other programs, text run as code, clipboard and other apps) and since which version. Filter by one capability, or save the table as a note. See **What each plugin can do** below.
- **Weekly summary.** The **Insert this week's plugin summary** command lists the plugins that changed version in the last 7 days. An optional setting adds the same list to your daily note once a week (off by default; it never creates a note).
- **Who publishes it.** Update Radar remembers, for each installed plugin from the directory, the GitHub account of its entry and the author name, and compares them at every directory read (no request of its own). For 90 days **Plugin health** lists what changed, with both repositories as links: **Moved** (another account, same author name), **Changed hands** (another account and another author name), **Moved to an archive** (an account with "archive" in its name, such as `community-archive`) and **Maintained again** (grey; a plugin that was moved to an archive and then left it or got a new release, with the account that maintains it). If a plugin whose entry changed hands has an update waiting, its row says so with the same facts, and the confirmation that appears when the update gains capabilities names it too. Update Radar learns of a change the first time it sees it after you install it; the first reading of each plugin only records it. The facts are the directory's: a changed author name can be a person who renamed their account, so this is a prompt to look at the two repositories, not a verdict. Every row also links **Obsidian's scorecard**, the plugin's page in Obsidian's own directory.
- **Plugin health.** Flags plugins that were **removed from the directory** (with the reason), have had **no release in two or more years**, or are **not from the directory** (installed by hand or with BRAT). Next to a "No release in 2+ years" flag there is a "How to tell" link to [How to tell if an Obsidian plugin is abandoned](https://perezamadorluisenrique-gif.github.io/plugin-inspector/abandoned/). Check a whole plugin list in the browser: [Plugin Inspector](https://perezamadorluisenrique-gif.github.io/plugin-inspector/abandoned/#check).

## Copy your setup to another vault

Set up one vault, then give the others the same plugins, settings and hotkeys. Run **Copy setup between vaults** (desktop only), choose the two vaults, look at what changes, and copy.

![The Copy setup between vaults window: from Personal to Work, three new plugins and one update, each with its settings, and "Not copied, for safety: apiKey"](https://raw.githubusercontent.com/perezamadorluisenrique-gif/community-update-checker/main/docs/copy-setup.png)

- **You see it first.** Every plugin, setting and hotkey that would change, with its value before and after. Untick what should stay as it is. Nothing is written until you press **Copy**.
- **What is copied:** plugins (with their version and whether they are on), their settings, hotkeys, themes, snippets and appearance, and editor and core plugin options.
- **Passwords stay behind.** The passwords, API keys, tokens, licence keys and device ids that Update Radar recognises are never copied, and the window names each one it left out so you can type it yourself. It recognises them by the name of the setting and by the shape of the value, so a secret under a name that says nothing could be missed: have a look at the values before copying.
- **What the other vault already has stays**: plugins only it has, its own hotkeys, its own passwords, and any plugin that is newer there.
- **Left for you to decide** (unticked, with the reason): settings of plugins that sync or publish a vault, settings that are mostly a list of notes, and settings from an older version of a plugin.
- **Undo this copy** puts back what was there. The last three copies are kept in `update-radar-setup`, inside the configuration folder of the vault that received them.

It works in both directions. The vault that is not in this window has to be closed to copy into it, because Obsidian would write over the changes. Your notes are never read or changed, except to see whether a folder a setting mentions exists. Nothing is sent anywhere.

## Files outside this vault

**Copy setup between vaults reads, and when you ask it writes, the configuration folder (`.obsidian`) of another vault on your computer.** That is outside the vault you have open, so Obsidian's review and Update Radar's own check say that it can access files outside the vault. It happens only in that window, or when an extension calls `setup` (see **Extension API**), only in vaults Obsidian already lists on this computer, and it writes in the other vault only after you press **Copy** or **Undo this copy**. An extension can only write into the vault that is open. Nothing of this runs on phones and tablets.

## Network use

**This plugin sends web requests, to GitHub only.** There is no analytics and no other service.

- Once a day it reads three public files from `obsidianmd/obsidian-releases` (the plugin list, the removed list and the stats), the same ones Obsidian itself uses.
- The author name of each entry comes from the same plugin list; it is kept next to the repository, in `data.json`, to notice changes. Just before **Update** installs something, the removed list is read again only if the copy from the last check is more than a day old, so a plugin the directory removed meanwhile is not installed.
- For each installed plugin from the directory, it reads that plugin's latest `manifest.json` from its GitHub releases, like Obsidian's own update check.
- When at least one community theme is installed (and **Check themes too** is on), it reads the theme list `community-css-themes.json` from `obsidianmd/obsidian-releases` once a day, and for each installed theme from that list its `manifest.json` from the theme's repository on `raw.githubusercontent.com` (and its `versions.json` when the latest version needs a newer Obsidian). Updating a theme downloads `theme.css` and `manifest.json` from the theme's GitHub release, or from the repository when there is no release, like Obsidian. Unlike Obsidian, it does not report theme downloads to `releases.obsidian.md`.
- When an update is on offer and **Look at what an update changes before offering it** is on (the default), it downloads that plugin's new `main.js` and `manifest.json` from the same GitHub release the update would install, once per version (two requests, up to 20 MB), and reads the installed copies from your vault. The files are only read as text and compared; nothing is run. Turn the setting off and nothing extra is downloaded.
- When you open **Release notes** on a row, it reads that plugin's recent releases (one request) from the GitHub API.
- When another plugin asks for a plugin to be installed (**Extension API**, `install`) and you agree, it reads the plugin list, finds that release on the GitHub API and downloads its files from there.
- When you choose **Install an earlier version**, it lists the plugin's releases from the GitHub API and downloads `main.js`, `manifest.json` and `styles.css` from the release you pick.

Snoozing and waiting are worked out on your device; they send nothing. **Keep track of what each plugin can do** reads only the files already in your vault and sends nothing. The Pro tips (see **Pro**) are fixed text inside the plugin and send nothing either.

Nothing about your vault, notes or settings is sent. The requests do reveal your IP address to GitHub, as any download would. Turn off **Check shortly after Obsidian starts** and set **Check every** to *Never* to check only when you ask.

## What an update changes

Under each available update Update Radar says what the new version starts doing that the installed one does not, in five groups: making web requests (with the new addresses), reading or writing files outside the vault, running other programs, running text as code, and using the clipboard or opening outside links. It also lists, in a closed section, new addresses that are only mentioned, changes to `manifest.json` (author, minimum Obsidian version, desktop only, funding link), a large change in size and code that looks obfuscated. If something is gained, **Update** and **Update all** ask you first.

These are hints from reading the code, not a verdict: code that does harm can hide from this check, and harmless code can trigger it. Update Radar never says a plugin is safe. If it cannot read the files it says "Could not inspect this update", never "no changes". It was tested against 34 real pairs of plugin releases (`tests/corpus/`).

## What each plugin can do

With **Keep track of what each plugin can do** on (the default), Update Radar reads every installed plugin's `main.js` as text, in the background, about 25 seconds after Obsidian starts, with the same check as above. It reads a plugin again only when its version or file size changes, and works in small slices so Obsidian stays responsive (100 plugins of 500 KB take under 3 seconds in the test suite).

**Show what each plugin can do** opens the table: one row per installed plugin, its version and what it can do. Each capability says since which version: "since 1.4.0" when Update Radar saw the version that brought it, "at least since 1.2.0" when it was already there at the first read. **Save as note** writes the table, with the current filter, to a note named **What each plugin can do** (replaced each time) and opens it.

The same caution applies: these are hints from reading the code, never a verdict.

## Commands

| Command | What it does |
|---|---|
| Show plugin updates | Opens the list. Also on the ribbon. |
| Check for plugin updates now | Checks immediately and says how many updates there are. |
| Update all plugins | Installs every update that is available and compatible. |
| Update all themes | Installs every theme update that is available and compatible. |
| Install an earlier version of a plugin | Choose a plugin, then one of its previous releases, and install it. |
| Snooze updates of a plugin | Choose a plugin, then how long (1, 7, 30 or 90 days) to hide its updates. |
| Insert this week's plugin summary | Puts the list of plugins that changed in the last 7 days at the cursor. |
| Copy setup between vaults | Desktop only. Compares this vault with another one and copies plugins, settings, hotkeys and appearance. See **Copy your setup to another vault** above. |
| Show what each plugin can do | Opens the table of installed plugins by capability, with "since version" and **Save as note**. |

## Settings

| Setting | Default | What it does |
|---|---|---|
| Check shortly after Obsidian starts | on | One check about 15 seconds after startup. |
| Check every | 6 hours | While Obsidian stays open. 1, 3, 6, 12 or 24 hours, or never. |
| Wait before offering an update | 1 day on a new install; unchanged if you had saved a value, 0 included | Days since Update Radar first saw the release: 1, 3, 7, 14 or 30. Off offers it at once. Obsidian reviews every release and withdraws those that fail within 24 hours, so one day is a cheap margin. |
| Show the update count in the status bar | on | Hidden at zero. Not shown on mobile. |
| Include pre-releases when installing an earlier version | off | Also lists pre-releases. Drafts are never listed. |
| Show more plugins by the author | on | Lists, closed, the author's other plugins you have not installed at the bottom of the update view. See **More plugins by Siulved54** below. |
| Look at what an update changes before offering it | on | Reads the new files as text and shows, under each update, what it starts doing that the installed version does not. See **What an update changes** below. |
| Weekly summary in the daily note | off | Once a week, adds the plugins that changed in the last 7 days to the end of today's daily note, if it exists. |
| Ask before installing an update that gains capabilities | on | Update and Update all list the new capabilities and ask first. |
| Keep track of what each plugin can do | on | Reads installed plugins' `main.js` in the background (no network) for **Show what each plugin can do**. |
| Check themes too | on | Also checks the community themes installed in the vault. Nothing is requested for themes when none is installed. |
| Show Pro tips | on | One line about Update Radar Pro at the end of the updates view, and a tip in two places (see **Pro** below). Off hides them for good. |

## Extension API

Other plugins can build on Update Radar. Version 1 (1.4 since Update Radar 0.18.0, `apiMinor: 4`) is available as `app.plugins.getPlugin('update-radar').api`; a plugin that loads before Update Radar waits for the workspace event `update-radar:api-ready`, which carries the same object. The types are in [`src/api.ts`](src/api.ts), a file with no imports that can be copied as it is. `apiVersion` only goes up on a breaking change. The API sends nothing anywhere, and it does nothing until a plugin calls it.

| Call | What it does |
|---|---|
| `reports()` | The last check: for each installed plugin its id, name, installed and newest version, repository and state (`update`, `waiting`, `held`, `snoozed`, `ignored`, `blocked`, `current` or `none`). A copy. |
| `on('checked' \| 'installed', listener)` | Hears when a check produced a list, and when a plugin was updated or put back to an earlier version. Returns a function that removes it. |
| `beforeInstall(id, handler)` | Runs `handler` before every install and every return to an earlier version, one handler after the other. It may be async and return `{ veto: true, reason }` to stop that install; the user sees the reason. A handler that throws, or takes more than 20 seconds, does not block anything. |
| `holds(id, provider)` | Asked about each plugin that has an update on offer or waiting; returning `{ owner, label }` moves it to **Held by rules**. Call `refresh()` after the rules change. |
| `rowActions(id, provider)` | Adds entries to the right-click menu of every plugin row. |
| `release(repo, version)` | The GitHub release (notes, date, link) of a version, cached; the same data as **Release notes**. |
| `ignore(id, version)` | Skips exactly that version, like **Ignore this version**. |
| `install(id, version)` | New in 1.1. Installs exactly that version of a directory plugin from its GitHub release, installed or not, and leaves it turned off. Update Radar always asks the user first, in its own window (plugin, version and repository), so nothing installs in silence; the answer is `{ ok, error? }` and it never throws. `beforeInstall` handlers run only for a plugin that is already installed. Check `typeof api.install === 'function'` to support 0.5.x. |
| `getInspection(id, version)` | New in 1.2 (Update Radar 0.10.0, `apiMinor: 2`). What the pending update changes, from the inspection: `gained` and `lost` capabilities, `newHosts`, `manifest` changes, `sizeRatio`, `obfuscated`; or `null` when it was not inspected. Hints, not a verdict. Check `typeof api.getInspection === 'function'`. Since 0.11.0 hold providers are asked again once an inspection finishes. |
| `ownerChanges()` | New in 1.3 (Update Radar 0.16.0, `apiMinor: 3`). The owner changes of installed plugins seen in the last 90 days, newest first: `id`, `kind` (`moved`, `handed`, `archived` or `maintained`), `fromRepo`, `toRepo`, `fromAuthor`, `toAuthor` and `at`. Facts from the directory, not a verdict; empty until the first check. Check `typeof api.ownerChanges === 'function'`. |
| `setup` | New in 1.4 (Update Radar 0.18.0, `apiMinor: 4`), desktop only. `vaults()` lists the vaults of this computer, `compare(from)` says what differs, `copy(from, keys)` copies the parts you name into the vault that is open, and `undo(id)` puts them back. It never writes in another vault, and passwords, keys and device ids are left out as in the window. Check `api.setup`. |
| `busy()`, `refresh()` | Whether a check or install is running; redraw the list from the last check (no network). |

Registering the same `id` again replaces the earlier registration. Everything an extension registered is dropped when Update Radar unloads, so register again on `update-radar:api-ready`.

## Notes

- Updating uses Obsidian's internal plugin installer, which is not part of the public API. If a future Obsidian changes it, the plugin says so instead of failing silently; updating from **Settings → Community plugins** keeps working either way.
- The plugin directory only serves the latest version of each plugin, so **Install an earlier version** downloads from the plugin's GitHub releases instead. Everything is downloaded and checked first (it must be the same plugin, and not need a newer Obsidian than yours). Only then are `main.js`, `manifest.json` and `styles.css` replaced, and if writing fails the old files are put back. The plugin's `data.json` is never touched. The plugin is then turned off and on again. A release without `main.js` and `manifest.json` attached cannot be installed. An older version may not understand settings a newer one saved; Update Radar cannot know.
- Release notes are shown with code-block languages removed and `[[links]]` escaped, so nothing in them runs and nothing in them touches your vault.
- Plugins with updates are installed one at a time; this plugin's own update is installed last.
- "No release in 2+ years" uses the directory's last-release date. Plenty of finished plugins are stable rather than abandoned; the flag is a prompt to look, not a verdict. [How to tell if a plugin is abandoned](https://perezamadorluisenrique-gif.github.io/plugin-inspector/abandoned/) lists the signs to check.
- Versions are compared as semantic versions, so `1.10.0` is newer than `1.9.0` and a pre-release such as `2.0.0-beta.1` is older than `2.0.0`. A version that is not semver (four parts, a date) counts as an update whenever it differs, like Obsidian's own check.
- "Wait before offering an update" counts from the day Update Radar first saw the release, because the manifest carries no date. That is never earlier than the real release, so a release is never offered too soon; on a fresh install the count starts that day.
- Plugins that are not in the directory cannot be checked for updates and appear only under health.
- Themes are matched to the theme directory by name, as Obsidian does. Themes that are not in the directory, legacy themes (a single `obsidian.css` from before Obsidian 0.16) and old single-file themes in the `themes` folder are not checked. Release notes, **Install an earlier version**, health flags and the **Extension API** are about plugins only: theme updates are not in `reports()` and fire no `beforeInstall` or `installed` events.

## Pro

[Update Radar Pro](https://plugins.bolsterfy.com/plugins/update-radar-pro?ref=readme-update-radar) is an optional paid companion (one-time payment): a copy of each plugin before it updates, undo of a whole update session with a choice per plugin, a safe start after an update that breaks Obsidian, restore points, a guided search for the plugin that breaks something, and a lock file to make another vault match this one. Everything described above stays free in this plugin, and this plugin never needs Pro.

**Pro tips (static, inside this plugin only).** Update Radar shows one line about Update Radar Pro at the end of its updates view. It also shows a one-line tip in two of its own places: in that view after **Update all** installs three or more updates (in place of the line at the end), and in the **Install an earlier version** dialog; each of these two shows at most once every 14 days. The text is fixed and ships with the plugin: nothing is loaded from the internet, nothing is counted or sent, and **Learn more** only opens the Pro page of the shop in your browser. **Don't show again**, or the **Show Pro tips** setting, turns them all off for good. Nothing is shown when Update Radar Pro is installed.

## Installation

In Obsidian, open **Settings → Community plugins → Browse** and search for "Update Radar".

**Interface languages:** English, 简体中文, 日本語, 한국어, Español, Deutsch, Français, Português (Brasil) and Русский, following Obsidian's language setting. A translation that reads wrong? [Open an issue](https://github.com/perezamadorluisenrique-gif/community-update-checker/issues/new/choose) with the text and what it should say.

## More plugins by Siulved54

This plugin shows static, text-only suggestions of the author's other free plugins in its own interface: three in its settings and, at the bottom of the update view, a closed list of the ones you have not installed (**Show more plugins by the author** turns that list off). The list is part of the plugin: no ads are loaded from the internet, nothing is tracked and nothing is installed. A **View** button only opens that plugin's page in Obsidian when you click it.

| Plugin | What it does | Source |
| --- | --- | --- |
| [Shared Blocks](https://obsidian.md/plugins?id=shared-blocks) | Write a block of text once and reuse it in any note. Edit the source and every reference re-renders live. | [shared-blocks](https://github.com/perezamadorluisenrique-gif/shared-blocks) |
| [Text Case and Cleanup](https://obsidian.md/plugins?id=text-format) | Change case, make camelCase or slugs, sort lines and remove duplicates, and repair text pasted out of a PDF, without touching code or URLs. | [text-format](https://github.com/perezamadorluisenrique-gif/text-format) |
| [Typography as You Type](https://obsidian.md/plugins?id=typography-as-you-type) | Curly quotes, dashes and ellipses as you type, kept out of code and maths, with Backspace to take one back. | [smart-typography-plugin](https://github.com/perezamadorluisenrique-gif/smart-typography-plugin) |
| [Section Numbering](https://obsidian.md/plugins?id=section-numbering) | Number headings as an outline (1, 1.1, 1.2) and keep every link to them working when they renumber. | [section-numbering](https://github.com/perezamadorluisenrique-gif/section-numbering) |
| [Spreadsheet to Table](https://obsidian.md/plugins?id=spreadsheet-to-table) | Paste cells from Excel or Google Sheets as a Markdown table with a real header, insert CSV files, and copy tables back out. | [spreadsheet-to-table](https://github.com/perezamadorluisenrique-gif/spreadsheet-to-table) |
| [Hybrid Line Numbers](https://obsidian.md/plugins?id=hybrid-line-numbers) | Relative and hybrid line numbers for Vim-style jumps, where a folded section counts as one line. | [hybrid-line-numbers](https://github.com/perezamadorluisenrique-gif/hybrid-line-numbers) |
| [List Item Callouts](https://obsidian.md/plugins?id=list-item-callouts) | Colour a single list item as a callout by starting it with a character such as `&`, `!` or `?`. | [list-item-callouts](https://github.com/perezamadorluisenrique-gif/list-item-callouts) |
| [Folder Counts](https://obsidian.md/plugins?id=folder-counts) | See how many notes or files each folder holds, right in the file explorer, with a vault total and folder exclusions. | [folder-counts](https://github.com/perezamadorluisenrique-gif/folder-counts) |
| [Note Reading Time](https://obsidian.md/plugins?id=note-reading-time) | Reading time of the current note or your selection in the status bar, optionally saved to a property. | [note-reading-time](https://github.com/perezamadorluisenrique-gif/note-reading-time) |
| [Task Rollover](https://obsidian.md/plugins?id=task-rollover) | Roll unfinished tasks from your last daily note into today's when it is created, with a real undo. | [task-rollover](https://github.com/perezamadorluisenrique-gif/task-rollover) |
| [Zoom Into Section](https://obsidian.md/plugins?id=zoom-into-section) | Zoom into a heading or list item to see only it and its contents, with a breadcrumb bar to climb back out. | [zoom-into-section](https://github.com/perezamadorluisenrique-gif/zoom-into-section) |
| [Link Title on Paste](https://obsidian.md/plugins?id=link-title-on-paste) | Paste a web address and get a Markdown link with the page's title, fetched in the background and undone in one step. | [link-title-on-paste](https://github.com/perezamadorluisenrique-gif/link-title-on-paste) |
| [Dataview to Bases](https://obsidian.md/plugins?id=dataview-to-bases) | Convert Dataview queries into Bases blocks, and see which queries in your vault can be converted. | [dataview-to-bases](https://github.com/perezamadorluisenrique-gif/dataview-to-bases) |
| [Line Editing Commands](https://obsidian.md/plugins?id=line-editing-commands) | Duplicate, join, sort and reverse lines, insert blank lines and jump to a line number, with multi-cursor support. | [line-editing-commands](https://github.com/perezamadorluisenrique-gif/line-editing-commands) |
| [Note Mover Rules](https://obsidian.md/plugins?id=note-mover-rules) | Move notes into folders by ordered rules on tags, properties, titles and paths, with a preview before any bulk move. | [note-mover-rules](https://github.com/perezamadorluisenrique-gif/note-mover-rules) |
| [Tab History](https://obsidian.md/plugins?id=tab-history) | Keeps each tab's back and forward history across restarts, and adds commands to move, maximize and close tabs. | [tab-history](https://github.com/perezamadorluisenrique-gif/tab-history) |
| [URL Cards](https://obsidian.md/plugins?id=url-cards) | Shows web addresses as cards with title, description and image, and reads existing cardlink blocks. | [url-cards](https://github.com/perezamadorluisenrique-gif/url-cards) |
| [Vim Config](https://obsidian.md/plugins?id=vim-config) | Loads a vimrc-style file from your vault so your key mappings and editor commands are ready when vim mode starts. | [vim-config](https://github.com/perezamadorluisenrique-gif/vim-config) |
| [Task Archive](https://obsidian.md/plugins?id=task-archive) | Moves completed tasks, with their sub-items, into an archive section or note. | [task-archive](https://github.com/perezamadorluisenrique-gif/task-archive) |
| [Revisit Later](https://obsidian.md/plugins?id=revisit-later) | Link the current note into a future daily note, with a date typed in plain English, so it comes back when you want to review it. | [revisit-later](https://github.com/perezamadorluisenrique-gif/revisit-later) |
| [Explorer Colors Plus](https://obsidian.md/plugins?id=explorer-colors-plus) | Color files and folders in the file explorer, with a palette, cascading to children, and import from File Color. | [explorer-colors-plus](https://github.com/perezamadorluisenrique-gif/explorer-colors-plus) |
| [Book Lookup](https://obsidian.md/plugins?id=book-lookup) | Create book notes from Open Library or Google Books, with cover images, ISBN search and Book Search compatible templates. | [book-lookup](https://github.com/perezamadorluisenrique-gif/book-lookup) |
| [Web Search Menu](https://obsidian.md/plugins?id=web-search-menu) | Search the web for selected text or the note title from the right-click menu, with engines you define. | [web-search-menu](https://github.com/perezamadorluisenrique-gif/web-search-menu) |
| [Word Lookup](https://obsidian.md/plugins?id=word-lookup) | Look up any word in a sidebar dictionary with definitions, phonetics, synonyms and antonyms, or create a note for it. | [word-lookup](https://github.com/perezamadorluisenrique-gif/word-lookup) |
| [Quick Translate](https://obsidian.md/plugins?id=quick-translate) | Translate the selection or a whole note into another language with no account, keeping links, code and front matter untouched. | [quick-translate](https://github.com/perezamadorluisenrique-gif/quick-translate) |
| [Dice Rolls](https://obsidian.md/plugins?id=dice-rolls) | Inline dice rolls you click to reroll, in Live Preview and Reading view, with full dice notation, a roll dialog and a roll history. Reads Dice Roller notes. | [dice-rolls](https://github.com/perezamadorluisenrique-gif/dice-rolls) |
| [Claude Studio](https://obsidian.md/plugins?id=claude-studio) | Notion-style AI writing, chat and vault tools powered by your local Claude Code CLI. | [claude-studio](https://github.com/perezamadorluisenrique-gif/claude-studio) |
| [Book Studio](https://obsidian.md/plugins?id=book-studio) | Turn notes into a print-ready paperback PDF and an EPUB 3, entirely on your device. | [book-studio](https://github.com/perezamadorluisenrique-gif/book-studio) |
| [Emoji Search](https://obsidian.md/plugins?id=emoji-search) | Insert emojis from a searchable picker or by typing a :shortcode. | [emoji-search](https://github.com/perezamadorluisenrique-gif/emoji-search) |
| [Inline TOC](https://obsidian.md/plugins?id=inline-toc) | Show a live table of contents inside any note with a toc code block, or insert a plain Markdown one. | [inline-toc](https://github.com/perezamadorluisenrique-gif/inline-toc) |
| [Run Code Blocks](https://obsidian.md/plugins?id=run-code-blocks) | Adds a Run button to code blocks and shows the output right below, for JavaScript, Python, shell and more. | [run-code-blocks](https://github.com/perezamadorluisenrique-gif/run-code-blocks) |
| [Canvas Finder](https://obsidian.md/plugins?id=canvas-finder) | Fuzzy-search the cards and files on a canvas and jump straight to the match. | [canvas-finder](https://github.com/perezamadorluisenrique-gif/canvas-finder) |
| [Folder Index Notes](https://obsidian.md/plugins?id=folder-index-notes) | Keeps an index note in each folder up to date with links to the notes and subfolders inside it. | [folder-index-notes](https://github.com/perezamadorluisenrique-gif/folder-index-notes) |
| [Random Note Filters](https://obsidian.md/plugins?id=random-note-filters) | Open or link a random note from a folder, tag, property or the current search results. | [random-note-filters](https://github.com/perezamadorluisenrique-gif/random-note-filters) |
| [Split by Heading](https://obsidian.md/plugins?id=split-by-heading) | Split a note into one note per heading, with links back in the source. | [split-by-heading](https://github.com/perezamadorluisenrique-gif/split-by-heading) |

All of them are in the community directory: Settings -> Community plugins ->
Browse, then search for the name. Demos and install links for every one:
[the catalog](https://perezamadorluisenrique-gif.github.io/catalog/).

### Pro and templates

Optional paid extras, one-time payment. Everything in the free plugins stays free.

- [Update Radar Pro](https://perezamadorluisenrique-gif.github.io/pro/update-radar/): A copy before every update, undo a whole update session, safe start after a broken update.
- [Book Studio Pro](https://perezamadorluisenrique-gif.github.io/pro/book-studio/): Genre themes, a back-of-book index, box sets, several editions and a sales kit for Book Studio.
- [Section Numbering Pro](https://perezamadorluisenrique-gif.github.io/pro/section-numbering/): Numbering profiles, cross-references, multi-note documents and Word export.
- [Typography Pro](https://perezamadorluisenrique-gif.github.io/pro/typography/): Your own typography profiles and dialogue dashes for Typography as You Type.
- [Text Case Pro](https://perezamadorluisenrique-gif.github.io/pro/text-case/): Vault-wide find and replace and per-folder recipes for Text Case.
- [Dataview to Bases Pro](https://perezamadorluisenrique-gif.github.io/pro/dataview-to-bases/): Fixes property types and checks the values before you switch to Bases.
- [KDP Book Vault](https://perezamadorluisenrique-gif.github.io/pro/kdp-book-vault/): A ready-made book vault for Book Studio, with two sample books.
- [Thesis and Report Vault](https://perezamadorluisenrique-gif.github.io/pro/thesis-vault/): A thesis and report vault numbered with Section Numbering.
- [Writer bundle](https://perezamadorluisenrique-gif.github.io/pro/bundles/writer/): Typography Pro and Text Case Pro together.
- [Author bundle](https://perezamadorluisenrique-gif.github.io/pro/bundles/author/): Book Studio Pro, KDP Book Vault and Typography Pro together.
- [Academic bundle](https://perezamadorluisenrique-gif.github.io/pro/bundles/academic/): Section Numbering Pro, the Thesis and Report Vault and Typography Pro together.
- [All Obsidian bundle](https://perezamadorluisenrique-gif.github.io/pro/bundles/all-obsidian/): Every Obsidian Pro and template in one purchase.

Follow new plugins and updates on X: [@luenpereza](https://x.com/luenpereza)
