// What an update would change, read from the plugin's own files. These are hints, not verdicts: a
// pattern in minified code can be harmless, and code that does harm can hide from a pattern. Pure; the
// plugin downloads the files and passes the text in.

// The "Inspect" link on each row: a fixed address on our own site, built from the plugin id. Nothing is sent
// anywhere until the user clicks it, and the id is the only thing in the address.
const INSPECTOR = 'https://perezamadorluisenrique-gif.github.io/plugin-inspector/';

export function inspectUrl(id: string): string {
  return `${INSPECTOR}?q=${encodeURIComponent(id)}`;
}

// The "Obsidian's scorecard" link on each row: the plugin's own page in Obsidian's community directory, which
// shows the checks Obsidian runs on every release. Built from the plugin id; nothing is requested until a click.
export function scorecardUrl(id: string): string {
  return `https://community.obsidian.md/plugins/${encodeURIComponent(id)}`;
}

// "How to tell" next to a "No release in 2+ years" flag: the guide on our own site, in Spanish for a Spanish
// interface and in English otherwise. A plain link: nothing is requested until the user clicks it.
const GUIDE = 'https://perezamadorluisenrique-gif.github.io/plugin-inspector/';

export function guideUrl(locale: string): string {
  return locale === 'es' ? `${GUIDE}es/abandonados/` : `${GUIDE}abandoned/`;
}

/** Larger files are not analysed: the download is refused. */
export const MAX_BYTES = 20 * 1024 * 1024;

export interface PluginFiles {
  main: string;
  manifest: string;
}

// ---------------------------------------------------------------------------------------------------------
// Views of the source. One linear pass splits the text into code, comments and string literals; every view
// keeps the original length, so an offset found in one view points at the same place in the others.

/** A string literal (or the static text of a template literal) found outside comments. */
interface Literal {
  /** Offset of the first character inside the quotes. */
  start: number;
  /** Offset just past the last character inside the quotes. */
  end: number;
  /** Raw text between the quotes, escapes not decoded. */
  text: string;
  /** True for embedded data: a run of more than DATA_RUN characters without white space. */
  data: boolean;
}

interface Views {
  /** Comments and the contents of every string literal blanked: only the code itself. */
  code: string;
  /** Comments and data strings blanked; other string contents kept (they may hold module names or code). */
  kept: string;
  literals: Literal[];
}

/** A string with a run of more than this many characters without white space is embedded data (base64, fonts, minified CSS). */
export const DATA_RUN = 200;

const KEYWORDS_BEFORE_REGEX = new Set(['return', 'typeof', 'case', 'do', 'else', 'in', 'of', 'new', 'delete', 'void', 'throw', 'instanceof', 'yield', 'await']);

const isIdent = (c: number) => (c >= 48 && c <= 57) || (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || c === 36 || c === 95 || c > 127;
const isSpace = (c: number) => c === 32 || c === 9 || c === 10 || c === 13 || c === 11 || c === 12 || c === 0xa0;

function hasLongRun(text: string): boolean {
  let run = 0;
  for (let i = 0; i < text.length; i++) {
    if (isSpace(text.charCodeAt(i))) run = 0;
    else if (++run > DATA_RUN) return true;
  }
  return false;
}

/** Splits JavaScript into views. A heuristic lexer (no parser): good enough for bundled plugin code, and linear in time. */
/** Characters the lexer reads between two pauses of a stepped inspection. */
const LEX_STEP = 100_000;

function* viewSteps(src: string): Generator<void, Views, void> {
  const n = src.length;
  const comment: Array<[number, number]> = [];
  const literals: Literal[] = [];
  // Brace depth of each open `${` of a template literal.
  const templates: number[] = [];
  let depth = 0;
  // Whether a `/` here starts a regular expression: true after an operator or at the start.
  let regexOk = true;

  const addLiteral = (start: number, end: number) => {
    const text = src.slice(start, end);
    literals.push({ start, end, text, data: text.length > DATA_RUN && hasLongRun(text) });
  };

  // Reads a template literal's static text from i (just past "`" or "}"); returns the offset after it.
  const template = (i: number): number => {
    const start = i;
    while (i < n) {
      const c = src.charCodeAt(i);
      if (c === 92) i += 2;
      else if (c === 96) {
        addLiteral(start, i);
        regexOk = false;
        return i + 1;
      } else if (c === 36 && src.charCodeAt(i + 1) === 123) {
        addLiteral(start, i);
        templates.push(depth);
        depth++;
        regexOk = true;
        return i + 2;
      } else i++;
    }
    addLiteral(start, n);
    return n;
  };

  let i = 0;
  let pauseAt = LEX_STEP;
  while (i < n) {
    if (i >= pauseAt) {
      yield;
      pauseAt = i + LEX_STEP;
    }
    const c = src.charCodeAt(i);
    if (isSpace(c)) {
      i++;
    } else if (c === 47 && src.charCodeAt(i + 1) === 47) {
      const end = src.indexOf('\n', i);
      const stop = end === -1 ? n : end;
      comment.push([i, stop]);
      i = stop;
    } else if (c === 47 && src.charCodeAt(i + 1) === 42) {
      const end = src.indexOf('*/', i + 2);
      const stop = end === -1 ? n : end + 2;
      comment.push([i, stop]);
      i = stop;
    } else if (c === 34 || c === 39) {
      // A quoted string ends at the same quote or, if broken, at the end of the line.
      let j = i + 1;
      while (j < n) {
        const d = src.charCodeAt(j);
        if (d === 92) j += 2;
        else if (d === c || d === 10) break;
        else j++;
      }
      addLiteral(i + 1, Math.min(j, n));
      i = j + 1;
      regexOk = false;
    } else if (c === 96) {
      i = template(i + 1);
    } else if (c === 47 && regexOk) {
      // A regular expression literal: ends at an unescaped "/" outside a class, never past the line.
      let j = i + 1;
      let inClass = false;
      while (j < n) {
        const d = src.charCodeAt(j);
        if (d === 92) j += 2;
        else if (d === 10) break;
        else if (d === 91) {
          inClass = true;
          j++;
        } else if (d === 93) {
          inClass = false;
          j++;
        }
        else if (d === 47 && !inClass) break;
        else j++;
      }
      i = j + 1;
      while (i < n && isIdent(src.charCodeAt(i))) i++;
      regexOk = false;
    } else if (isIdent(c)) {
      const start = i;
      while (i < n && isIdent(src.charCodeAt(i))) i++;
      // Every keyword is 2 to 10 lowercase letters: only those names are looked up.
      const len = i - start;
      regexOk = len >= 2 && len <= 10 && c >= 97 && c <= 122 && KEYWORDS_BEFORE_REGEX.has(src.slice(start, i));
    } else {
      if (c === 123) depth++;
      else if (c === 125) {
        if (templates.length && templates[templates.length - 1] === depth - 1) {
          templates.pop();
          depth--;
          i = template(i + 1);
          continue;
        }
        depth--;
      }
      regexOk = c !== 41 && c !== 93 && c !== 125;
      i++;
    }
  }

  // Blank by character ranges: the text between ranges is kept as slices, each range becomes spaces with
  // its line breaks kept, so offsets and line numbers hold. Linear, and far cheaper than a per-unit copy.
  const spaces: string[] = [];
  const space = (len: number) => (len < 256 ? (spaces[len] ??= ' '.repeat(len)) : ' '.repeat(len));
  const blank = (ranges: Array<[number, number]>): string => {
    ranges.sort((a, b) => a[0] - b[0]);
    const parts: string[] = [];
    let at = 0;
    let nl = -1; // the first line break at or after `from`, moved forward only, so the search stays linear
    for (const [s, e] of ranges) {
      if (e <= at) continue;
      const from = Math.max(s, at);
      parts.push(src.slice(at, from));
      if (nl !== n && nl < from) {
        nl = src.indexOf('\n', from);
        if (nl === -1) nl = n;
      }
      parts.push(nl >= e ? space(e - from) : src.slice(from, e).replace(/[^\n]/g, ' '));
      at = e;
    }
    parts.push(src.slice(at));
    return parts.join('');
  };
  const spans = (ls: Literal[]): Array<[number, number]> => ls.map((l) => [l.start, l.end]);
  yield;
  const code = blank([...comment, ...spans(literals)]);
  yield;
  return {
    code,
    kept: blank([...comment, ...spans(literals.filter((l) => l.data))]),
    literals: literals.filter((l) => !l.data),
  };
}

// ---------------------------------------------------------------------------------------------------------
// Capabilities

export const CAPABILITIES = ['network', 'files-outside-vault', 'run-programs', 'dynamic-code', 'clipboard-and-external'] as const;
export type Capability = (typeof CAPABILITIES)[number];

export const CAPABILITY_LABELS: Record<Capability, string> = {
  network: 'Makes web requests',
  'files-outside-vault': 'Reads or writes files outside the vault',
  'run-programs': 'Starts other programs',
  'dynamic-code': 'Runs text as code',
  'clipboard-and-external': 'Uses the clipboard or opens other apps',
};

/** A module loaded by name: require("x"), import("x"), from "x". Run on the `kept` view, so code embedded in a string counts too. */
const moduleRe = (names: string) => new RegExp(`(?:\\brequire\\s*\\(\\s*|\\bimport\\s*\\(\\s*|\\bfrom\\s*)["'\`](?:node:)?(?:${names})["'\`]`);

const FS_MODULE = moduleRe('fs|fs/promises|original-fs');
const PROCESS_MODULE = moduleRe('child_process');
const NET_MODULE = moduleRe('https?|net|tls|dgram|http2');

// Patterns on the `code` view (comments and strings blanked). None uses a lookbehind: one anywhere stops the
// whole plugin from loading on iPhones before iOS 16.4, so "not preceded by" is written as a consumed character.
/** fetch( as a global call: not a method (`x.fetch(`) unless the object is the global one. */
const FETCH = /(?:^|[^\w$.]|\b(?:globalThis|window|self)\.)fetch\s*\(/g;
/** The global fetch handed to a library (`globalThis.fetch.bind(globalThis)`, `fetch: window.fetch`). */
const GLOBAL_FETCH = /\b(?:globalThis|window|self)\.fetch\b(?!\s*\()/;
/** Obsidian's request()/requestUrl(), also minified as `(0,x.request)(`. */
const OBSIDIAN_REQUEST = /(?:^|[^\w$])requestUrl\s*\(|\.requestUrl\s*\)?\s*\(|\(\s*0\s*,\s*[\w$]+\.request\s*\)\s*\(|\b[\w$]*obsidian[\w$]*\.request\s*\(/;
const NETWORK_OBJECTS = /\bnew\s+(?:XMLHttpRequest|WebSocket|EventSource)\b|\bnavigator\.sendBeacon\s*\(/;
const ELECTRON_SHELL = /\belectron\.shell\.(?!openExternal\b)\w+|\bshell\.(?:openPath|openItem|showItemInFolder)\s*\(/;
const EVAL = /(^|[^\w$.])eval\s*\(/g;
const NEW_FUNCTION = /\bnew\s+Function\s*\(/;
const CLIPBOARD = /\bnavigator\.clipboard\b|\bclipboard\.(?:read|write)\w*\s*\(|\belectron\.clipboard\b|\bopenExternal\b/;

/** Offset just past the parenthesis that closes the one at `open`, or -1. */
function closeParen(code: string, open: number): number {
  let d = 0;
  for (let i = open; i < code.length && i < open + 2000; i++) {
    const c = code.charCodeAt(i);
    if (c === 40) d++;
    else if (c === 41 && --d === 0) return i + 1;
  }
  return -1;
}

/** eval(...) is a call unless it is a method definition (`eval(e){`) or a function named eval. */
function hasEvalCall(code: string): boolean {
  EVAL.lastIndex = 0;
  for (let m = EVAL.exec(code); m; m = EVAL.exec(code)) {
    // The last character matched is "("; the next search may need it as the character before "eval".
    EVAL.lastIndex -= 1;
    const start = m.index + (m[1]?.length ?? 0);
    const before = code.slice(Math.max(0, start - 12), start);
    if (/\bfunction\s*$/.test(before)) continue;
    const close = closeParen(code, m.index + m[0].length - 1);
    if (close !== -1 && /^\s*\{/.test(code.slice(close, close + 20))) continue;
    return true;
  }
  return false;
}

/** fetch() of a local path ("/x" or "app://") reads Obsidian's own files, not the internet. */
function hasWebFetch(code: string, kept: string): boolean {
  FETCH.lastIndex = 0;
  for (let m = FETCH.exec(code); m; m = FETCH.exec(code)) {
    FETCH.lastIndex -= 1; // the "(" may be the character before the next "fetch"
    const arg = kept.slice(m.index + m[0].length, m.index + m[0].length + 12);
    if (/^\s*["'`](?:\/|app:\/\/)/.test(arg)) continue;
    return true;
  }
  return false;
}

function capabilitiesOf(v: Views): Capability[] {
  const { code, kept } = v;
  // Each pattern runs only when its literal word is in the text: same result, far less work on big bundles.
  const any = (text: string, ...words: string[]) => words.some((w) => text.includes(w));
  const has: Record<Capability, boolean> = {
    network:
      (any(kept, 'http', 'net', 'tls', 'dgram') && NET_MODULE.test(kept)) ||
      (code.includes('fetch') && (hasWebFetch(code, kept) || GLOBAL_FETCH.test(code))) ||
      (code.includes('request') && OBSIDIAN_REQUEST.test(code)) ||
      (any(code, 'XMLHttpRequest', 'WebSocket', 'EventSource', 'sendBeacon') && NETWORK_OBJECTS.test(code)),
    'files-outside-vault': kept.includes('fs') && FS_MODULE.test(kept),
    'run-programs': (kept.includes('child_process') && PROCESS_MODULE.test(kept)) || (code.includes('shell.') && ELECTRON_SHELL.test(code)),
    'dynamic-code': (code.includes('eval') && hasEvalCall(code)) || (code.includes('Function') && NEW_FUNCTION.test(code)),
    'clipboard-and-external': any(code, 'clipboard', 'openExternal') && CLIPBOARD.test(code),
  };
  return CAPABILITIES.filter((c) => has[c]);
}

// ---------------------------------------------------------------------------------------------------------
// Hosts

/** Hosts that only document something (specs, namespaces, references): listed apart as "mentioned". */
const DOC_HOSTS = ['w3.org', 'json-schema.org', 'schema.org', 'mozilla.org', 'whatwg.org', 'ecma-international.org', 'ietf.org', 'unicode.org', 'reactjs.org', 'react.dev', 'nodejs.org', 'obsidian.md', 'npmjs.com', 'npmjs.org', 'example.com', 'example.org', 'localhost'];

const URL_RE = /\b(?:https?|wss?):\/\/([^\s/"'`\\<>)(\][{},;?#|*^]+)/gi;

function cleanHost(raw: string): string | null {
  const host = raw.replace(/^[^@]*@/, '').replace(/:\d+$/, '').toLowerCase().replace(/\.$/, '');
  if (!/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/.test(host)) return null;
  // A real public name ends in a letter TLD; bare IPs and placeholders are left out.
  if (!/\.[a-z]{2,}$/.test(host) && host !== 'localhost') return null;
  return host;
}

const isDocHost = (host: string) => DOC_HOSTS.some((d) => host === d || host.endsWith(`.${d}`));

interface Hosts {
  /** Hosts in URLs the code may connect to or hand to the user. */
  used: Set<string>;
  /** Hosts in documentation: specification and namespace hosts, links inside prose or Markdown. */
  mentioned: Set<string>;
}

/**
 * A URL counts as used when it is the start of a string literal (`"https://api.x.com/v1"`, a template
 * `https://${...}`), or the value of an href/src attribute. A URL inside prose (a changelog, help text,
 * a Markdown link) is a mention.
 */
function hostsOf(literals: Literal[]): Hosts {
  const used = new Set<string>();
  const mentioned = new Set<string>();
  // Bundles repeat the same few hosts many times: each raw host is cleaned and classified once.
  const seen = new Map<string, { host: string; doc: boolean } | null>();
  for (const lit of literals) {
    const text = lit.text;
    if (!text.includes('://')) continue;
    URL_RE.lastIndex = 0;
    for (let m = URL_RE.exec(text); m; m = URL_RE.exec(text)) {
      let known = seen.get(m[1]);
      if (known === undefined) {
        const host = cleanHost(m[1]);
        known = host ? { host, doc: isDocHost(host) } : null;
        seen.set(m[1], known);
      }
      if (!known) continue;
      const lead = m.index ? text.slice(0, m.index) : '';
      const direct = !lead || /^\s*$/.test(lead) || /\b(?:href|src|action)\s*=\s*\\?["']?$/i.test(lead);
      (direct && !known.doc ? used : mentioned).add(known.host);
    }
  }
  for (const h of used) mentioned.delete(h);
  return { used, mentioned };
}

// ---------------------------------------------------------------------------------------------------------
// Obfuscation

/** Shannon entropy in bits per character. */
export function entropy(text: string): number {
  if (!text) return 0;
  const counts = new Map<number, number>();
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    counts.set(c, (counts.get(c) ?? 0) + 1);
  }
  let h = 0;
  for (const k of counts.values()) {
    const p = k / text.length;
    h -= p * Math.log2(p);
  }
  return h;
}

/**
 * How hidden the code looks. Plain character entropy per line does not tell an obfuscated bundle from a
 * minified one (on the corpus, ordinary bundles reach 5.84 bits per character, Excalidraw with its embedded
 * data, and javascript-obfuscator output starts at 5.24), so two narrower measures are used:
 *
 * - `encodedEntropy`: entropy of all short string literals written only in the base64 alphabet (8 or more
 *   characters), pooled. Readable names and keys stay low (corpus maximum 5.14, remotely-save); string arrays
 *   encoded in base64 or RC4 by an obfuscator score 5.56-5.67. Measured only with MIN_ENCODED literals or more.
 * - `hexNames`: share of identifiers named like `_0x1f2a3b`, javascript-obfuscator's default names (0 in
 *   every corpus bundle, 0.43-0.59 in obfuscated ones).
 */
export const OBFUSCATION_THRESHOLD = { encodedEntropy: 5.35, hexNames: 0.1 } as const;
const MIN_ENCODED = 20;

export interface Obfuscation {
  encodedEntropy: number;
  hexNames: number;
}

const HEX_NAME = /^_0x[0-9a-f]{4,}$/;
/** [\w$] without the u flag: ASCII letters, digits, _ and $. */
const isWord = (c: number) => (c >= 48 && c <= 57) || (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || c === 95 || c === 36;

function obfuscationOf(v: Views): Obfuscation {
  const encoded = v.literals.map((l) => l.text).filter((t) => t.length >= 8 && /^[A-Za-z0-9+/=]+$/.test(t));
  // Identifiers as /[A-Za-z_$][\w$]*/g would find them, counted without building an array of names.
  const code = v.code;
  let names = 0;
  let hex = 0;
  for (let i = 0; i < code.length; ) {
    const c = code.charCodeAt(i);
    if ((c >= 65 && c <= 90) || (c >= 97 && c <= 122) || c === 95 || c === 36) {
      const start = i++;
      while (i < code.length && isWord(code.charCodeAt(i))) i++;
      names++;
      if (c === 95 && i - start >= 7 && code.startsWith('_0x', start) && HEX_NAME.test(code.slice(start, i))) hex++;
    } else i++;
  }
  return {
    encodedEntropy: encoded.length >= MIN_ENCODED ? entropy(encoded.join('')) : 0,
    hexNames: names ? hex / names : 0,
  };
}

export const looksObfuscated = (o: Obfuscation): boolean =>
  o.encodedEntropy > OBFUSCATION_THRESHOLD.encodedEntropy || o.hexNames > OBFUSCATION_THRESHOLD.hexNames;

// ---------------------------------------------------------------------------------------------------------
// Manifest

export const MANIFEST_FIELDS = ['author', 'authorUrl', 'isDesktopOnly', 'minAppVersion', 'fundingUrl'] as const;

export interface ManifestChange {
  field: (typeof MANIFEST_FIELDS)[number];
  from: string;
  to: string;
}

const show = (v: unknown): string =>
  v === undefined || v === null || v === '' ? '(none)' : typeof v === 'object' ? JSON.stringify(v) : typeof v === 'string' ? v : typeof v === 'number' || typeof v === 'boolean' ? String(v) : '(unknown)';

function parseManifest(text: string): Record<string, unknown> {
  try {
    const json: unknown = JSON.parse(text);
    return typeof json === 'object' && json !== null && !Array.isArray(json) ? (json as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export function manifestChanges(before: string, after: string): ManifestChange[] {
  const a = parseManifest(before);
  const b = parseManifest(after);
  const out: ManifestChange[] = [];
  for (const field of MANIFEST_FIELDS) {
    if (JSON.stringify(a[field] ?? null) !== JSON.stringify(b[field] ?? null)) out.push({ field, from: show(a[field]), to: show(b[field]) });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------
// The inspection

export interface Inspection {
  capabilities: Capability[];
  hosts: string[];
  mentioned: string[];
  obfuscation: Obfuscation;
  bytes: number;
}

const byteLength = (s: string) => new TextEncoder().encode(s).length;

/**
 * The same inspection in small steps, for background work: the caller may yield to the interface
 * between steps (each `next()` runs one step; the last returns the result).
 */
export function* inspectSteps(main: string): Generator<void, Inspection, void> {
  const v = yield* viewSteps(main);
  yield;
  const capabilities = capabilitiesOf(v);
  yield;
  const { used, mentioned } = hostsOf(v.literals);
  return {
    capabilities,
    hosts: [...used].sort(),
    mentioned: [...mentioned].sort(),
    obfuscation: obfuscationOf(v),
    bytes: byteLength(main),
  };
}

/** What one main.js can do, as far as its text shows. */
export function inspect(main: string): Inspection {
  const steps = inspectSteps(main);
  for (;;) {
    const r = steps.next();
    if (r.done) return r.value;
  }
}

export interface Comparison {
  /** Capabilities the new version has and the installed one does not. */
  gained: Capability[];
  lost: Capability[];
  /** Hosts the new version may connect to or hand to the user that the installed one never named. */
  newHosts: string[];
  /** New hosts named only in documentation. */
  mentioned: string[];
  manifest: ManifestChange[];
  /** Size of the new main.js over the installed one. */
  sizeRatio: number;
  /** The new code looks deliberately hidden. */
  obfuscated: boolean;
}

/** Compares the installed files with the new ones. */
export function compare(before: PluginFiles, after: PluginFiles): Comparison {
  const a = inspect(before.main);
  const b = inspect(after.main);
  const known = new Set([...a.hosts, ...a.mentioned]);
  return {
    gained: b.capabilities.filter((c) => !a.capabilities.includes(c)),
    lost: a.capabilities.filter((c) => !b.capabilities.includes(c)),
    newHosts: b.hosts.filter((h) => !known.has(h)),
    mentioned: b.mentioned.filter((h) => !known.has(h)),
    manifest: manifestChanges(before.manifest, after.manifest),
    sizeRatio: a.bytes ? b.bytes / a.bytes : 0,
    obfuscated: looksObfuscated(b.obfuscation),
  };
}

/** The two files of a release, from a text fetcher that is replaced in tests. Tags are usually the bare version; some authors prefix "v". */
export async function fetchRelease(fetchText: (url: string) => Promise<string>, repo: string, version: string): Promise<PluginFiles> {
  let lastError: unknown = null;
  for (const tag of [version, `v${version}`]) {
    try {
      const base = `https://github.com/${repo}/releases/download/${encodeURIComponent(tag)}`;
      const [main, manifest] = await Promise.all([fetchText(`${base}/main.js`), fetchText(`${base}/manifest.json`)]);
      if (byteLength(main) > MAX_BYTES) throw new Error('main.js is larger than 20 MB; not analysed');
      return { main, manifest };
    } catch (e) {
      lastError = e;
    }
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}
