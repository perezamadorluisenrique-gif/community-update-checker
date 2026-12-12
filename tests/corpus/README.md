# Corpus of real plugin version pairs

34 pairs of consecutive releases of real community plugins, used to test the update inspection (`src/inspect.ts`).
The plugin files belong to their authors, so they are **not** in this repository. `pairs.json` keeps, for each pair,
the release tags, the download address and the SHA-256 of each file (`main.js` and `manifest.json`, before and after).
`node tests/corpus/corpus.ts --check` downloads them into `node_modules/.cache/update-radar-corpus/` and verifies every hash.

- `group: "auto"`: the 20 most downloaded plugins with the two newest releases, taken without looking (2026-11-30).
  Nearly all should show no new capability.
- `group: "hand"`: 14 pairs chosen because something changes or because a naive search is fooled (`note` says which).

`expected` was written by reading the code around each hit in the two files, not by running the analyzer:

- `gained` / `lost`: capabilities the new version starts or stops using: `network`, `files-outside-vault`,
  `run-programs`, `dynamic-code`, `clipboard-and-external`. A capability counts only if the old version did not already have it
  (a plugin that already made web requests does not "gain" network when it adds another call).
- `newHosts`: addresses the code may connect to or hand to the user that the old version did not have. Hosts that only appear in
  comments, documentation links or XML/JSON-schema namespaces are not listed.
- `manifest`: fields of `manifest.json` that changed among `author`, `authorUrl`, `isDesktopOnly`, `minAppVersion`, `fundingUrl`.

Add a pair with `node tests/corpus/corpus.ts --pick <id> <owner/repo> [--before <tag> --after <tag>] [--hand "why"]`, then fill
`expected` by hand. Hints, not verdicts: the corpus measures false alarms and missed changes, it does not prove a plugin safe.
