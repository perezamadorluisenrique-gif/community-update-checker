import assert from 'node:assert/strict';
import test from 'node:test';

import { findSecrets, isSecretName, isSecretValue, withoutSecrets, isMoment, withoutMoments } from '../src/setup/secrets.ts';

test('names of passwords, keys and tokens as real plugins write them', () => {
  for (const name of [
    'password', 'apiKey', 'API_KEY', 'openAIApiKey', 'openAIKey', 'OPENAI_API_KEY', 'openaikey', 'api-key', 'accessToken', 'githubToken', 'personalAccessToken', 'clientSecret', 'secretAccessKey', 'accessKeyID', 'encryptionPassphrase',
    'chatGTPKey', 'license', 'licenseCode', 'licenseKey', 'translateKey', 'taskboneAPIkey', 'pin', 'couchDB_PASSWORD', 'webhookUrlSecret', 'deeplApiKey', 'authToken', 'todoistToken', 'cookie', 'jwt',
  ]) assert.ok(isSecretName(name), name);
});

test('settings that only look like one are copied', () => {
  for (const name of [
    'key', 'hotkey', 'keyboard', 'keyboardLayout', 'maxTokens', 'max_tokens', 'tokenLimit', 'showTokenCount', 'primaryKey', 'propertyKey', 'dateKey', 'keys', 'monkey', 'passwordHint', 'author', 'authorName', 'tokenPath', 'apiKeyUrl',
    'usePassword', 'shortcutKey', 'enterKey', 'pinned', 'compass', 'bypass', 'secretary',
  ]) assert.ok(!isSecretName(name), name);
});

test('a key is recognised by its text under any name', () => {
  for (const v of [
    `sk-${'a1B2'.repeat(6)}`, `ghp_${'a1B2'.repeat(8)}`, `github_pat_${'a1B2'.repeat(8)}`, `AIza${'a1B2'.repeat(8)}`, 'https://me:hunter2@dav.example.com/notes', 'https://x.io/feed?token=abcdef123456', 'Bearer abcdefghijkl123456', '{"api_key":"abc123"}',
    'Xk29dLq0Ww8ZpA71mNbVc3RtYu5Io4Pq',
  ]) assert.ok(isSecretValue(v), v);
  for (const v of ['Daily notes/2024', 'https://example.com/path?page=2', 'YYYY-MM-DD', '#ff00aa', 'a-long-css-class-name-that-is-not-a-secret-at-all', '{"theme":"dark"}', 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAA'])
    assert.ok(!isSecretValue(v), v);
});

test('the value left out is what the target has, or nothing; the rest is copied', () => {
  const source = { apiKey: 'mine-1', folder: 'Inbox', server: { password: 'mine-2', url: 'https://a.io' }, deviceId: 'laptop-1' };
  const target = { apiKey: 'yours', folder: 'Old', server: { password: 'theirs', url: 'https://b.io' } };
  assert.deepEqual(withoutSecrets(source, target), {
    value: { apiKey: 'yours', folder: 'Inbox', server: { password: 'theirs', url: 'https://a.io' } },
    left: ['apiKey', 'server › password', 'deviceId'],
    empty: ['deviceId'],
  });
  assert.deepEqual(withoutSecrets(source, undefined).value, { folder: 'Inbox', server: { password: '', url: 'https://a.io' } });
});

test('nothing secret ever gets into the copy, wherever it is', () => {
  const canary = 'CANARY-7f3a';
  const source = {
    password: canary, list: [{ id: 'a', token: canary }, { name: 'b', apiKey: canary }], secrets: { x: canary, y: [canary] }, deep: { a: { b: { clientSecret: canary } } }, credentials: [canary], json: JSON.stringify({ password: canary }),
  };
  const { value, left } = withoutSecrets(source, undefined);
  assert.ok(!JSON.stringify(value).includes(canary), JSON.stringify(value));
  assert.ok(!left.join().includes(canary));
  assert.equal(left.length, 7);
});

test('in a list each entry keeps the key of its own twin, whatever the order', () => {
  const source = { models: [{ name: 'gpt', apiKey: 's1', temp: 1 }, { name: 'claude', apiKey: 's2', temp: 2 }] };
  const target = { models: [{ name: 'claude', apiKey: 't2', temp: 0 }, { name: 'other', apiKey: 't3' }] };
  assert.deepEqual(withoutSecrets(source, target).value, { models: [{ name: 'gpt', apiKey: '', temp: 1 }, { name: 'claude', apiKey: 't2', temp: 2 }, { name: 'other', apiKey: 't3' }] }, 'an entry with a key that only the target has stays');
});

test('numbers after the name, a name beside its value, and lowercase keys', () => {
  const hex = '0a1b2c3d4e5f60718293a4b5c6d7e8f9';
  const source = { password2: 'hunter2', token1: 'q1w2e3', env: [{ name: 'DB_PASSWORD', value: 'hunter2' }, { name: 'LANG', value: 'es' }], key: hex, fileHash: hex, noteId: hex };
  const { value, left } = withoutSecrets(source, undefined);
  assert.deepEqual(value, { env: [{ name: 'DB_PASSWORD', value: '' }, { name: 'LANG', value: 'es' }], fileHash: hex, noteId: hex });
  assert.deepEqual(left, ['password2', 'token1', 'env › 1 › value', 'key']);
});

test('a whole block with a password that only the target has is kept', () => {
  assert.deepEqual(withoutSecrets({ accounts: { home: { user: 'a' } } }, { accounts: { home: { user: 'b' }, work: { user: 'c', password: 'mine' }, old: { user: 'd' } } }).value, { accounts: { home: { user: 'a' }, work: { user: 'c', password: 'mine' } } });
});

test('a password only the target has is kept', () => {
  assert.deepEqual(withoutSecrets({ a: 1 }, { a: 0, token: 'mine', other: 2 }).value, { a: 1, token: 'mine' });
});

test('an empty password is not a password, and __proto__ is just a name', () => {
  assert.deepEqual(findSecrets({ password: '', token: null, apiKey: [] }), []);
  const { value } = withoutSecrets(JSON.parse('{"__proto__":{"polluted":true},"a":1}'), undefined);
  assert.equal(({} as { polluted?: boolean }).polluted, undefined);
  assert.equal(JSON.stringify(value), '{"__proto__":{"polluted":true},"a":1}');
});

test('when something happened is each vault’s own', () => {
  const source = { lastCheck: 1766822400000, checkedAt: 1766822400, when: '2026-12-27T08:00:00Z', width: 1766822400, day: '2026-12-27' };
  assert.deepEqual(Object.entries(source).filter(([k, v]) => isMoment(k, v)).map(([k]) => k), ['lastCheck', 'checkedAt', 'when']);
  assert.deepEqual(withoutSecrets(source, { lastCheck: 1700000000000, when: '', width: 3 }).value, { ...source, lastCheck: 1700000000000 }, 'without one of its own the plugin gets a valid one');
  assert.deepEqual(withoutMoments({ a: [{ lastCheck: 1766822400000, x: 1 }] }), { a: [{ lastCheck: null, x: 1 }] });
});
