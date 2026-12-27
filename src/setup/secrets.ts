// Which values of a plugin's settings are passwords, keys or the identity of one vault, so that
// copying a setup to another vault can leave them out. Pure; nothing here ever logs or returns a value.

export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
export type JsonObject = { [key: string]: Json };

export const isObject = (v: unknown): v is JsonObject => typeof v === 'object' && v !== null && !Array.isArray(v);

/** `openAIKey` -> open, ai, key; `API_KEY` -> api, key. */
export function words(name: string): string[] {
  return name
    .replace(/([a-z\d])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

/** One of these words is enough. */
const STRONG = new Set([
  'password', 'passwords', 'passwd', 'pwd', 'passphrase', 'passcode', 'secret', 'secrets', 'credential', 'credentials', 'cred', 'creds',
  'apikey', 'apikeys', 'apitoken', 'accesstoken', 'refreshtoken', 'authtoken', 'authorization', 'bearer', 'jwt', 'pat', 'mnemonic', 'cookie', 'cookies',
  'licensekey', 'licencekey', 'privatekey', 'secretkey', 'accesskey', 'clientsecret', 'encryptionkey', 'activation', 'webhook', 'oauth', 'pass', 'sessdata', 'license', 'licence',
]);
/** "token" and "key" are also counted, measured and pressed: these neighbours say it is not a password. */
const TOKEN_IS_NUMBER = new Set(['max', 'min', 'limit', 'count', 'counts', 'counter', 'usage', 'used', 'budget', 'per', 'size', 'window', 'threshold', 'show', 'display', 'total', 'estimate', 'number', 'num', 'warning', 'context', 'output', 'input']);
/** `<one of these> key` is a secret; a lone `key` (a hotkey, a map key, a frontmatter key) is not. */
const KEY_OF = new Set([
  'api', 'access', 'private', 'secret', 'license', 'licence', 'encryption', 'encrypt', 'auth', 'app', 'client', 'account', 'subscription', 'signing', 'master', 'ssh', 'pgp', 'gpg', 'user', 'service', 'consumer', 'developer', 'dev', 'server',
  'openai', 'ai', 'anthropic', 'claude', 'gemini', 'google', 'groq', 'mistral', 'deepseek', 'openrouter', 'azure', 'cohere', 'perplexity', 'xai', 'grok', 'huggingface', 'deepl', 'zotero', 'readwise', 'todoist', 'notion', 'tmdb', 'omdb', 'steam', 'youtube', 'unsplash', 'pexels', 'pixabay', 'aws', 's3', 'bing', 'moby', 'giphy', 'llm', 'gpt', 'gtp', 'chatgpt', 'translate', 'derivation', 'weread', 'whisper', 'elevenlabs', 'deepgram', 'assemblyai', 'tavily', 'serpapi', 'brave', 'exa', 'jina', 'voyage', 'pinecone', 'supabase', 'firebase', 'algolia', 'mapbox', 'maptiler', 'weather', 'openweather', 'linear', 'jira', 'raindrop', 'pinboard', 'imgur', 'smms', 'cloudinary', 'imgbb', 'baidu', 'youdao', 'tencent', 'dashscope', 'qwen', 'moonshot', 'zhipu', 'siliconflow', 'doubao', 'volc',
]);
const NOT_A_VALUE = new Set(['name', 'names', 'field', 'property', 'path', 'url', 'endpoint', 'enabled', 'enable', 'show', 'hide', 'visible', 'type', 'mode', 'expires', 'expiry', 'expiration', 'at', 'date', 'time', 'length', 'hint', 'label', 'placeholder', 'use', 'has', 'is', 'required', 'template', 'timeout', 'header', 'location', 'source', 'store', 'storage', 'id']);

/** True when a setting called `name` holds a password, key or token. */
export function isSecretName(name: string): boolean {
  // `password2`, `token_1`: the number says nothing.
  const w = words(name).map((x) => x.replace(/\d+$/, '')).filter(Boolean);
  if (!w.length) return false;
  const last = w[w.length - 1];
  // The public half of an access key (`accessKeyId`) is useless without the other and belongs to the same account.
  if (/access_?key_?id$/i.test(name)) return true;
  // "passwordEnabled", "tokenExpiresAt", "secretsPath": about a password, not one. "clientSecretId" stays out too.
  if (w.length > 1 && (NOT_A_VALUE.has(last) || ['is', 'has', 'use', 'show', 'enable', 'hide'].includes(w[0]))) return false;
  if (w.some((x) => STRONG.has(x))) return true;
  if (w.some((x) => x === 'token' || x === 'tokens')) {
    if (w.some((x) => TOKEN_IS_NUMBER.has(x))) return false;
    return true;
  }
  if (w.length === 1 && last === 'pin') return true;
  const at = w.findIndex((x) => x === 'key' || x === 'keys');
  if (at > 0 && KEY_OF.has(w[at - 1])) return true;
  // `openaikey`, `deeplapikey`: written as one word.
  return /api_?key/i.test(name) || w.some((x) => /(?:api|access|secret|private|license|licence|openai|encryption)key$|(?:api|access|auth|refresh|bearer)token$|password$/.test(x));
}

/** Ids that tell one vault or device from another; two vaults with the same one confuse the plugin or its server. */
const IDENTITY = /^(?:install(?:ation)?|device|machine|vault|instance|node|peer)_?-?(?:id|uuid|guid|name)$/i;
export const isIdentityName = (name: string): boolean => IDENTITY.test(name);

const VALUE_PATTERNS: readonly RegExp[] = [
  /\bsk-[A-Za-z0-9_-]{16,}/, // OpenAI, Anthropic, OpenRouter, DeepSeek
  /\b(?:sk|rk|pk)_(?:live|test)_[A-Za-z0-9]{10,}/,
  /\bgh[pousr]_[A-Za-z0-9]{20,}/,
  /\bgithub_pat_[A-Za-z0-9_]{20,}/,
  /\bglpat-[A-Za-z0-9_-]{16,}/,
  /\bxox[abeoprs]-[A-Za-z0-9-]{10,}/,
  /\bAKIA[A-Z0-9]{16}\b/,
  /\bAIza[A-Za-z0-9_-]{30,}/,
  /\bgsk_[A-Za-z0-9]{20,}/,
  /\bhf_[A-Za-z0-9]{20,}/,
  /\bntn_[A-Za-z0-9]{20,}|\bsecret_[A-Za-z0-9]{20,}/,
  /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/, // JWT
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\b[a-z][a-z0-9+.-]*:\/\/[^\s/:@]+:[^\s/@]+@/i, // https://user:password@host
  /[?&](?:access_?token|api_?key|token|secret|password|sig|signature)=[^&\s]{6,}/i,
  /^(?:Bearer|Basic)\s+[A-Za-z0-9+/=._-]{12,}$/i,
  /\bhttps:\/\/(?:hooks\.slack\.com\/services|(?:\w+\.)?discord(?:app)?\.com\/api\/webhooks)\//i,
];

/** A long run of mixed letters and digits reads as a key even under a name that says nothing. */
function looksRandom(text: string): boolean {
  return /^[A-Za-z0-9_-]{32,}$/.test(text) && /[a-z]/.test(text) && /[A-Z]/.test(text) && (text.match(/\d/g)?.length ?? 0) >= 3 && !/[a-z]{12,}/.test(text);
}

/** The same in small letters or as hexadecimal, which is also how prints of files and ids look: the name decides. */
const lowRandom = (name: string, text: string): boolean =>
  /^[a-z0-9]{32,}$/.test(text) && (text.match(/\d/g)?.length ?? 0) >= 4 && !/hash|sha\d*|md5|sum|print|etag|rev|commit|version|id$|ids$/i.test(name);

/** True when the text itself gives it away, whatever the setting is called. */
export function isSecretValue(text: string): boolean {
  if (text.length < 10 || text.startsWith('data:')) return false;
  if (VALUE_PATTERNS.some((p) => p.test(text)) || looksRandom(text)) return true;
  // Settings kept as JSON inside a string.
  if (/^\s*[[{]/.test(text) && text.length < 200_000) {
    try {
      return findSecrets(JSON.parse(text) as Json).length > 0;
    } catch {
      return false;
    }
  }
  return false;
}

const filled = (v: Json | undefined): v is Json => v !== undefined && v !== null && v !== '' && v !== false && !(Array.isArray(v) && !v.length) && !(isObject(v) && !Object.keys(v).length);

/** Arrays are matched by an entry's own id or name, never by position: another vault's list may be in another order. */
function twin(item: Json, list: Json | undefined): Json | undefined {
  if (!isObject(item) || !Array.isArray(list)) return undefined;
  for (const k of ['id', 'uuid', 'key', 'name', 'title', 'label', 'url', 'host']) {
    const own = item[k];
    if (typeof own !== 'string' || !own) continue;
    const found = list.filter((x) => isObject(x) && x[k] === own);
    if (found.length === 1) return found[0];
  }
  return undefined;
}

/**
 * A moment in time (`lastCheck: 1766822400000`): what this vault did and when, never a choice of the user.
 * It is not copied over the one the target has, and it does not count as a change of the settings.
 */
export function isMoment(name: string, v: Json | undefined): boolean {
  if (typeof v === 'string') return /^\d{4}-\d\d-\d\d[T ]\d\d:\d\d/.test(v);
  if (typeof v !== 'number') return false;
  const timeName = /last|time|stamp|date|check|seen|sync|updated|created/i.test(name) || /At$/.test(name);
  return (v > 1.3e12 && v < 2.3e12) || (timeName && v > 1.3e9 && v < 2.3e9);
}

/** The same settings with every moment blanked, to tell whether anything else changed. */
export function withoutMoments(value: Json, name = ''): Json {
  if (isMoment(name, value)) return null;
  if (Array.isArray(value)) return value.map((v) => withoutMoments(v));
  if (!isObject(value)) return value;
  const out: JsonObject = {};
  for (const [k, v] of Object.entries(value)) Object.defineProperty(out, k, { value: withoutMoments(v, k), enumerable: true, configurable: true, writable: true });
  return out;
}

export interface Cleaned {
  value: Json;
  /** Where the values left out are, as readable paths (`providers › 0 › apiKey`). Never the values. */
  left: string[];
  /** Those of `left` for which the target has no value of its own: someone may have to type them. */
  empty: string[];
}

const PATH = ' › ';

/**
 * `source` as it may be written into another vault: every password, key and vault identity is
 * replaced by what `target` already has there, or left out (a missing top-level setting falls back to
 * the plugin's default; deeper down an empty text keeps the shape the plugin expects).
 */
export function withoutSecrets(source: Json, target: Json | undefined): Cleaned {
  const left: string[] = [];
  const empty: string[] = [];
  const walk = (value: Json, mine: Json | undefined, path: string[], secretHere: boolean): Json | undefined => {
    if (secretHere || (typeof value === 'string' && isSecretValue(value))) {
      if (typeof value === 'boolean' || !filled(value)) return filled(mine) ? mine : value;
      left.push(path.join(PATH));
      if (filled(mine)) return mine;
      empty.push(path.join(PATH));
      return path.length === 1 ? undefined : Array.isArray(value) ? [] : isObject(value) ? {} : '';
    }
    if (mine !== undefined && isMoment(path[path.length - 1] ?? '', value) && isMoment(path[path.length - 1] ?? '', mine)) return mine;
    if (Array.isArray(value)) {
      const out: Json[] = [];
      value.forEach((item, i) => {
        const next = walk(item, twin(item, mine), [...path, String(i + 1)], false);
        if (next !== undefined) out.push(next);
      });
      // An entry only the target has goes, unless its password would go with it.
      if (Array.isArray(mine)) {
        for (const own of mine) if (!value.some((item) => twin(item, mine) === own) && findSecrets([own]).length) out.push(own);
      }
      return out;
    }
    if (isObject(value)) {
      const out: JsonObject = {};
      const theirs = isObject(mine) ? mine : {};
      for (const [k, v] of Object.entries(value)) {
        const own = Object.prototype.hasOwnProperty.call(theirs, k) ? theirs[k] : undefined;
        // `{ name: "DB_PASSWORD", value: "…" }`
        const named = /^(?:value|val)$/i.test(k) && ['name', 'key', 'id'].some((n) => typeof value[n] === 'string' && isSecretName(value[n]));
        const next = walk(v, own, [...path, k], named || isSecretName(k) || isIdentityName(k) || (typeof v === 'string' && lowRandom(k, v)));
        if (next !== undefined) Object.defineProperty(out, k, { value: next, enumerable: true, configurable: true, writable: true });
      }
      // A key only the target has is kept: that vault's password is never lost to a copy.
      for (const [k, v] of Object.entries(theirs)) {
        if (!Object.prototype.hasOwnProperty.call(value, k) && filled(v) && findSecrets({ [k]: v }).length) out[k] = v;
      }
      return out;
    }
    return value;
  };
  return { value: walk(source, target, [], false) ?? {}, left, empty };
}

/** The paths of every password, key or identity in `value`. */
export const findSecrets = (value: Json): string[] => withoutSecrets(value, undefined).left;
