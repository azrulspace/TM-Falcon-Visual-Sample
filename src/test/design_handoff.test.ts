import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { OUTPUT } from '../../scripts/build_design_handoff.mjs';

test('the developer package is up to date with tokens.json', () => {
  for (const [name, content] of Object.entries(OUTPUT)) {
    const saved = readFileSync(new URL(`../../docs/design-system/handoff/${name}`, import.meta.url), 'utf8');
    assert.ok(saved === content, `${name} is old. Run npm run design:handoff.`);
  }
});
