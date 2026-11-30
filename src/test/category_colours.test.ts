import assert from 'node:assert/strict';
import test from 'node:test';
import { categoryInk, categoryOn, categoryStyleSheet } from '../features/assets/colours.ts';
import { CATEGORY_COLOURS } from '../features/assets/config.ts';
import { createMemoryAssetsAdapter } from '../features/assets/localAdapter.ts';
import { contrastRatio, normalizeHex, readableOn } from '../lib/colour.ts';

test('hex input: three or six digits, trimmed and upper case', () => {
  assert.equal(normalizeHex(' #2f6 '), '#22FF66');
  assert.equal(normalizeHex('#7c3aed'), '#7C3AED');
  for (const bad of ['7C3AED', '#12', '#1234', '#GGGGGG', 'blue', '']) assert.equal(normalizeHex(bad), null, bad);
});

test('contrast against the dark surface, and the mark colour on a custom colour', () => {
  assert.equal(Math.round(contrastRatio('#FFFFFF', '#000000')), 21);
  assert.ok(contrastRatio('#101216', '#0F1011') < 3);
  assert.ok(contrastRatio('#2F6FED', '#0F1011') >= 3);
  assert.equal(readableOn('#101216'), 'light');
  assert.equal(readableOn('#FACC15'), 'dark');
});

test('every seeded category has a colour, and presets and custom values both become variables', () => {
  const { categories } = createMemoryAssetsAdapter().getSnapshot();
  for (const category of categories) assert.ok((CATEGORY_COLOURS as readonly string[]).includes(category.colour), category.code);
  assert.equal(categoryInk('teal'), 'var(--category-teal)');
  assert.equal(categoryInk('#7c3aed'), '#7C3AED');
  assert.equal(categoryOn('#101216'), 'var(--category-on-light)');
  assert.equal(categoryInk(undefined), 'var(--category-slate)');
  assert.equal(categoryStyleSheet(categories).split('\n').length, categories.length);
});
