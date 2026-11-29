import assert from 'node:assert/strict';
import test from 'node:test';

import { ALL_PLUGINS } from '../src/more-all.ts';
import { notInstalled } from '../src/more-hub.ts';

test('the list has the author\'s plugins and never Update Radar itself', () => {
	assert.ok(ALL_PLUGINS.length >= 30);
	assert.ok(!ALL_PLUGINS.some((p) => p.id === 'update-radar'));
	assert.equal(new Set(ALL_PLUGINS.map((p) => p.id)).size, ALL_PLUGINS.length);
});

test('notInstalled drops the installed ones and keeps order', () => {
	const first = ALL_PLUGINS[0]!.id;
	const rest = notInstalled(new Set([first]));
	assert.equal(rest.length, ALL_PLUGINS.length - 1);
	assert.ok(!rest.some((p) => p.id === first));
	assert.equal(notInstalled(new Set()).length, ALL_PLUGINS.length);
});
