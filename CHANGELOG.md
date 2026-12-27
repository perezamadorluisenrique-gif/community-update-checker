# Changelog

The release workflow uses the section named after the version being released
as the release description, so every version needs one. `npm version <x.y.z>`
renames the `Unreleased` heading below to that version.

## Unreleased

- New: **Copy setup between vaults** (command, and button in the updates view; desktop only). Choose two vaults and see what would change: plugins, their settings, hotkeys, themes and appearance, and editor options, with each value before and after. Untick what should stay, copy, and undo it if you change your mind.
- The passwords, API keys, tokens, licence keys and device ids that Update Radar recognises are never copied, and the window names the ones it left out.
- Settings of plugins that sync or publish a vault, lists of notes, and settings from an older version of a plugin are left unticked, with the reason.
- **This version can read and write files outside the vault, and this is why:** copying a setup means opening the `.obsidian` folder of the other vault. It happens only in that window, and it writes in the other vault only when you press **Copy** or **Undo this copy**. Your notes are not touched and nothing is sent. The README has the details.
- New: the Extension API has `setup` (API 1.4, `apiMinor: 4`), which can write only into the vault that is open.

## 0.17.0

- The updates view ends with one line about what Update Radar Pro adds; "Don't show again" hides it for good.
- Pro links (the Pro tip and "Pro and templates" in settings) open the Pro page in the shop.
- Fixed: the plugin did not load on iPhones with iOS older than 16.4.

## 0.16.2

- New README opening with a short demo, and a clearer description. The README no longer mentions a free trial of the Pro version, which does not exist.

## 0.16.1

- Fixed: **Go back** could do nothing after updating a plugin, when a check was running or the list changed while the update was installing. The list now always shows the version Obsidian has installed.
- Fixed: when Obsidian could not install an update, Update Radar still said the plugin had been updated. Now it says the update failed and keeps offering it.

## 0.16.0

- New: **who publishes it.** Update Radar now remembers the GitHub account and the author name behind each installed plugin's directory entry and, for 90 days, lists in **Plugin health** when the account changed (**Moved**, or **Changed hands** when the author name changed too), when the entry moved to an archive account (**Moved to an archive**) and when such a plugin is looked after again (**Maintained again**), with both repositories as links. An update of a plugin whose entry changed hands lately says so on its row and in the confirmation that appears when it gains capabilities. It uses the plugin list Update Radar already reads, with no new request, and the first reading of a plugin raises nothing. Facts, not a verdict. Translated into all nine languages.
- New: every row links **Obsidian's scorecard**, the plugin's page in Obsidian's community directory.
- New: the Extension API has `ownerChanges()` (API 1.3, `apiMinor: 3`).
- Changed: **Wait before offering an update** starts at 1 day on a new install (Obsidian reviews each release and withdraws those that fail within 24 hours). Saved settings, 0 included, are not touched.
- Changed: just before an update is installed, Update Radar looks at the directory's removed list again and does not install a plugin that was removed since the last check (the list is read again only when the copy is more than a day old).
- README: the top says what Update Radar does in three verbs and what Obsidian already does.

## 0.15.0

- New: **Undo an update in one click.** After updating a plugin, the notice has a **Go back to** button that puts back the version you had; for 30 days, while that update is installed, the list shows it under **Updated recently** with the same button. It downloads that version from the plugin's GitHub release, like **Install an earlier version**. Translated into all nine languages.

## 0.14.1

- Weekly summary: when Update Radar has not seen any plugin change version in your vault yet (a new install, or a quiet week), it now lists the installed plugins whose latest release the directory dates in the last 7 days, so the summary is useful from the first week. Translated into all nine languages.

## 0.14.0

- New: **weekly summary of plugin changes.** Update Radar now remembers when an installed plugin changes version. The command **Insert this week's plugin summary** puts a short list ("Plugins that changed in the last 7 days: 4", then each plugin with its old and new version) at your cursor. Turn on **Weekly summary in the daily note** and, once a week, the same list is added to the end of today's daily note. It is off by default, it only edits a daily note that already exists (it never creates one) and it writes nothing in a week with no changes. Everything stays on your computer. Translated into all nine languages.

## 0.13.0

- New: **active alternatives.** For a plugin with no release in two years, or one the directory removed, the health section lists up to three plugins of the directory that do a similar job and were released in the last year, from any author. It is worked out on your computer from the directory files Update Radar already reads, with no extra request, and is a hint, not a verdict. Translated into all nine languages.

## 0.12.0

- Optional, static Pro tip where Update Radar Pro would help. Turn it off with Show Pro tips.

## 0.11.1

- Links a short guide, "How to tell if an Obsidian plugin is abandoned", from the flag that marks a plugin with no release in two years.

## 0.11.0

- New: **see what each installed plugin can do.** The **Show what each plugin can do** command lists every installed plugin with what its code can do: make web requests, read or write files outside the vault, start other programs, run text as code, use the clipboard or open other apps. Each capability says since which version Update Radar has seen it. Filter by one capability, or save the table as a note.
- Update Radar reads the installed `main.js` files in the background, in small slices, and only again when a plugin changes. Nothing is downloaded or sent. Turn it off with **Keep track of what each plugin can do**.
- Faster inspection of large plugins.
- Extension API: hold providers are asked again when the inspection of an update finishes, so a hold can depend on `getInspection`.

## 0.10.0

- New: **see what an update changes before you install it.** Under each available update, Update Radar now says what the new version starts doing that the installed one does not: making web requests (with the new addresses), reading or writing files outside the vault, running other programs, running text as code, using the clipboard or opening outside links. It also lists author and manifest changes and code that looks obfuscated. These are hints from reading the code, not a verdict.
- New: **Update** and **Update all** ask first when an update gains capabilities. Turn the question off with **Ask before installing an update that gains capabilities**, or the whole feature with **Look at what an update changes before offering it** (it downloads the new main.js and manifest.json from the same GitHub release, once per version; nothing is run).
- Extension API 1.2: new `getInspection(id, version)`.

## 0.9.0

- New: **release notes for every version you skipped.** If you are several versions behind, **Release notes** now shows the notes of each release between yours and the newest (up to 10, newest first), not only the last one. It uses one GitHub request per plugin, made only when you open the notes.

## 0.8.1

- Phones: the folding headings in the update view (including "More plugins by the author") are now at least 32 px tall, so they are easy to tap.

## 0.8.0

- New: a closed list at the bottom of the update view with the author's other plugins that you have not installed, each with a **View** button that opens its page in Obsidian. It is a fixed list inside the plugin: nothing is loaded from the internet and nothing is installed. Turn it off with **Show more plugins by the author**.

## 0.7.0

- New: **theme updates.** Community themes installed in the vault are checked the same way Obsidian does and listed in their own section, with update one, **Update all themes** (also a command), ignore this version, snooze and the wait setting. The theme in use is applied again after its update. A new setting, **Check themes too** (on), turns it off; nothing is requested for themes when none is installed.
- Status bar: plugin and theme updates are counted separately ("2 plugin updates · 1 theme update").

## 0.6.0

- Extension API 1.1: `install(id, version)` lets another plugin ask for an exact version of a directory plugin, installed or not. Update Radar asks you first, in its own window, and leaves the plugin turned off. Nothing changes unless another plugin uses it.
- Update view: each plugin row has an "Inspect" link that opens that plugin in the Plugin Inspector web page (only when clicked; nothing is sent in the background).
- Extension API 1.1: other plugins can ask Update Radar to install a given version of a directory plugin; it shows what and from where and asks first.

## 0.5.1

- Settings: a link to more plugins, the optional Pro versions and template vaults (opens a web page when clicked).

## 0.5.0

- New: **Extension API (v1).** Other plugins can look at the last check, run code before an install and stop it, hold an update back with their own rule, add entries to a plugin row's menu, and hear when a check or an install finished. It is reached through `app.plugins.getPlugin('update-radar').api`, or the `update-radar:api-ready` workspace event. See **Extension API** in the README. Nothing changes unless another plugin uses it.
- New: a **Held by rules** section in the list, for updates an extension holds back. **Update now** installs one anyway.

## 0.4.0

- New: **Snooze a plugin.** Hide every update of one plugin for 1, 7, 30 or 90 days from its row, its right-click menu or the new command; it comes back on its own, or use **Unsnooze**. Health warnings still show.
- New setting: **Wait before offering an update** (off by default). An update is listed under **Waiting** until Update Radar has seen it for that many days; a newer release restarts the wait. **Update now** skips it. Nothing extra is downloaded.

## 0.3.0

- Interface available in 8 more languages (Simplified Chinese, Japanese, Korean, Spanish, German, French, Brazilian Portuguese and Russian), following Obsidian's language setting.

## 0.2.0

- New: **Install an earlier version.** If an update broke a plugin, pick one of its previous GitHub releases and install it in one step. Your settings for the plugin are kept, and Update Radar stops offering the version you went back from.
- New setting: include pre-releases in that list (off by default).

## 0.1.3

- Settings now use Obsidian's declarative settings API, so they appear in the settings search on 1.13 and later; older versions keep the previous settings page.

## 0.1.2

- Renamed to Update Radar (id `update-radar`): the previous name was already taken by an earlier submission in the community directory. Settings are stored under the plugin id, so an install of 0.1.1 starts with default settings.

## 0.1.1

- Renamed to Community Update Checker (id `community-update-checker`): the community directory does not accept the words "plugin" or "obsidian" in a plugin's name, id or description. Settings are stored under the new id, so a 0.1.0 install starts with default settings.

## 0.1.0

- First release: background update check (at startup and every N hours) for the plugins installed from the directory, a status-bar count, a list with release notes, update one or all, ignore a version, updates held back when they need a newer Obsidian, and a health section for removed, long-unreleased and unlisted plugins.
