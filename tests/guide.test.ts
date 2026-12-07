import assert from 'node:assert/strict';
import test from 'node:test';

import { guideUrl } from '../src/inspect.ts';

test('the guide opens in Spanish for a Spanish interface and in English for every other language', () => {
  assert.equal(guideUrl('es'), 'https://perezamadorluisenrique-gif.github.io/plugin-inspector/es/abandonados/');
  for (const l of ['en', 'zh', 'ja', 'ko', 'de', 'fr', 'pt-BR', 'ru']) {
    assert.equal(guideUrl(l), 'https://perezamadorluisenrique-gif.github.io/plugin-inspector/abandoned/');
  }
});
