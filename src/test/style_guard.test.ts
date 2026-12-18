import assert from 'node:assert/strict';
import test from 'node:test';
import { findForbiddenPackages, findViolations, readBaseline, RULES, tokensHash } from '../../scripts/style_guard.mjs';

test('no file adds a style outside the design system', () => {
  assert.deepEqual(findViolations(), []);
});

test('a new file with a raw style is rejected', () => {
  const samples: Record<string, string> = {
    hexColor: 'bg-[#1d4ed8]',
    tailwindPalette: 'text-red-500',
    primitive: 'bg-neutral-carbon',
    tokenOpacity: 'bg-primary/10',
    darkVariant: 'dark:bg-card',
    fontSize: 'text-[11px]',
    fontFamily: "font-['Roboto']",
    glass: 'backdrop-blur-md',
  };
  for (const [rule, sample] of Object.entries(samples)) {
    assert.equal(sample.match(RULES[rule as keyof typeof RULES][0] as RegExp)?.length, 1, rule);
    assert.equal(findViolations({ 'src/New.tsx': { [rule]: 1 } }, {}).length, 1, rule);
  }
  const allowed = 'bg-card text-muted-foreground border-border bg-status-online-tint text-2xl text-sm text-xs type-16 font-mono w-1/2';
  for (const [rule, [pattern]] of Object.entries(RULES)) assert.equal(allowed.match(pattern as RegExp), null, rule);
});

test('no second UI, icon or font library is installed', () => {
  assert.deepEqual(findForbiddenPackages(), []);
});

test('the token list only changes with approval from the design owner', () => {
  assert.equal(tokensHash(), readBaseline().tokensSha256, 'tokens.json changed. Follow "Changing a token" in AGENTS.md section 0.');
});
