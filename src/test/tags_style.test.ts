import assert from 'node:assert/strict';
import test from 'node:test';
import { readdirSync, readFileSync } from 'node:fs';

test('Tag screens use the project style contract', () => {
  const directory = 'src/features/tags';
  const files = [
    ...readdirSync(directory)
      .filter((file) => file.endsWith('.tsx'))
      .map((file) => directory + '/' + file),
    'src/pages/TagManagement.tsx',
    'src/pages/AdministrationSites.tsx',
  ];
  const forbidden =
    /#[0-9a-fA-F]{3,8}\b|\b(?:backdrop-blur|ExternalLink|shadow-(?:sm|md|lg|xl|2xl))\b|\b(?:bg-(?:popover|card|background|muted)|border-border)\/\d+\b|\btext-(?:base|lg|xl|3xl|4xl|5xl|\[\d+px\])/;
  for (const file of files)
    assert.doesNotMatch(readFileSync(file, 'utf8'), forbidden, file);
});
