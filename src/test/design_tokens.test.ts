import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { contrastRatio } from '../lib/colour.ts';

interface SemanticToken {
  name: string;
  css: string;
  dark: string;
  light: string;
}

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const tokens = JSON.parse(read('docs/design-system/tokens.json')) as {
  primitives: Record<string, string>;
  semantic: SemanticToken[];
  type: { size: number; lineHeight: number }[];
};
const primitivesCss = read('src/styles/primitives.css');
const indexCss = read('src/index.css');
const tailwind = indexCss.slice(indexCss.indexOf('@theme {'), indexCss.indexOf('/* Tailwind v4 dropped'));

const cssName = (primitive: string) => `--${primitive.replaceAll('/', '-')}`;
const darkStart = indexCss.indexOf('  .dark,\n  .theme_dark,');
const lightBlock = indexCss.slice(indexCss.indexOf('  .theme_light {\n    color-scheme: light;\n    \n'), darkStart);
const darkBlock = indexCss.slice(darkStart, indexCss.indexOf('\n  }\n', darkStart));
const valueIn = (block: string, name: string) => block.match(new RegExp(`\\n\\s*${name}:\\s*([^;]+);`))?.[1];

/** Kept in the older token files under their own names, so index.css does not declare them. */
const DECLARED_ELSEWHERE = ['--bg_overlay', '--bg_error_solid', '--shadow_xs', '--overlay-shadow'];

test('primitives.css holds the same colours as the Figma Primitives list', () => {
  for (const [name, value] of Object.entries(tokens.primitives)) {
    const [hex, alpha] = value.split('@');
    const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ');
    assert.equal(valueIn(primitivesCss, cssName(name)), alpha === undefined ? hex : `rgba(${channels}, ${alpha})`, name);
  }
});

test('every semantic token points at the same primitive in both themes', () => {
  for (const token of tokens.semantic.filter((t) => !DECLARED_ELSEWHERE.includes(t.css))) {
    assert.equal(valueIn(lightBlock, token.css), `var(${cssName(token.light)})`, `${token.name} light`);
    assert.equal(valueIn(darkBlock, token.css), `var(${cssName(token.dark)})`, `${token.name} dark`);
  }
});

test('every colour token has a Tailwind class', () => {
  for (const token of tokens.semantic.filter((t) => !t.name.startsWith('elevation/'))) {
    assert.ok(tailwind.includes(`var(${token.css})`), token.name);
  }
});

test('the type scale matches the Figma text styles', () => {
  for (const { size, lineHeight } of tokens.type) {
    const rule = `@utility type-${size} { font-size: ${size / 16}rem; line-height: ${lineHeight}; }`;
    assert.ok(tailwind.includes(rule), rule);
  }
});

test('light theme text stays readable on every surface', () => {
  const light = (name: string) => tokens.primitives[tokens.semantic.find((t) => t.name === name)!.light];
  const surfaces = ['surface/background', 'surface/card', 'surface/muted'].map(light);
  const inks = ['text/foreground', 'text/muted-foreground', 'text/placeholder', 'action/primary', 'action/destructive'];
  for (const token of tokens.semantic) if (/^(status|severity)\/(?!.*(tint|border)$)/.test(token.name)) inks.push(token.name);
  for (const ink of inks) for (const surface of surfaces) assert.ok(contrastRatio(light(ink), surface) >= 4.5, `${ink} on ${surface}`);
  for (const surface of surfaces) assert.ok(contrastRatio(light('border/input'), surface) >= 3, `input on ${surface}`);
});

test('every token and text size has a Figma id', () => {
  const map = JSON.parse(read('docs/design-system/figma-map.json')) as Record<'primitives' | 'colorMode' | 'textStyles', Record<string, string>>;
  assert.deepEqual(Object.keys(map.primitives).sort(), Object.keys(tokens.primitives).sort());
  assert.deepEqual(Object.keys(map.colorMode).sort(), tokens.semantic.map((t) => t.name).sort());
  for (const { size } of tokens.type) {
    for (const weight of ['Regular', 'Medium', 'Semibold', 'Bold']) {
      for (const name of [`${size} ${weight}`, `${size} Mono ${weight}`]) {
        assert.ok(Object.keys(map.textStyles).some((key) => key.endsWith(`/${name}`)), name);
      }
    }
  }
});
