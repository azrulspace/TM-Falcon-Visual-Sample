/**
 * Builds the package for the developer team from docs/design-system/tokens.json:
 * docs/design-system/handoff/ and falcon-design-tokens.zip. Never edit the output by hand.
 *
 *   npm run design:handoff
 *
 * src/test/design_handoff.test.ts fails when the output is older than tokens.json.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const DESIGN = fileURLToPath(new URL('../docs/design-system/', import.meta.url));
const tokens = JSON.parse(readFileSync(join(DESIGN, 'tokens.json'), 'utf8'));
const NOTE = 'Generated from the TM Falcon design tokens. Do not edit by hand.';

const variable = (primitive) => `--${primitive.replaceAll('/', '-')}`;
const leaf = (name) => name.split('/').pop();
const cssColor = (value) => {
  const [hex, alpha] = value.split('@');
  return alpha === undefined ? hex : `rgba(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')}, ${alpha})`;
};
const colors = tokens.semantic.filter((t) => !t.name.startsWith('elevation/'));
const group = (name) => name.split('/')[0];
const GROUPS = [...new Set(tokens.semantic.map((t) => group(t.name)))];
const title = (text) => text[0].toUpperCase() + text.slice(1);

/** The class a developer writes for a token. */
export function classOf({ name }) {
  const key = leaf(name);
  switch (group(name)) {
    case 'surface': return `bg-${key}`;
    case 'text': case 'icon': return `text-${key}`;
    case 'border': return key === 'ring' ? 'ring-ring' : `border-${key}`;
    case 'elevation': return { 'shadow-xs': 'shadow-xs', 'shadow-overlay': 'shadow-overlay', 'shadow-overlay-contact': 'shadow-overlay', 'pin-shadow': 'var(--pin-shadow)' }[key];
    default:
      if (key.endsWith('-tint') || key === 'error-solid' || key === 'sidebar' || key === 'sidebar-accent') return `bg-${key}`;
      if (key.endsWith('-border')) return `border-${key}`;
      if (key.endsWith('-ring')) return `ring-${key}`;
      return key.endsWith('-foreground') ? `text-${key}` : `bg-${key} text-${key}`;
  }
}

const theme = (mode) => {
  const alias = (name) => `var(${variable(tokens.semantic.find((t) => t.name === name)[mode])})`;
  const lines = GROUPS.filter((g) => g !== 'elevation').flatMap((g) => [
    '', `  /* ${title(g)} */`,
    ...colors.filter((t) => group(t.name) === g).map((t) => `  ${t.css}: var(${variable(t[mode])}); /* ${t.use} */`),
  ]);
  return [`  color-scheme: ${mode};`, ...lines, '', '  /* Elevation */',
    `  --shadow_xs: 0 1px 2px 0 ${alias('elevation/shadow-xs')};`,
    `  --overlay-shadow: 0 8px 32px 0 ${alias('elevation/shadow-overlay')}, 0 2px 6px -1px ${alias('elevation/shadow-overlay-contact')};`,
    `  --pin-shadow: ${alias('elevation/pin-shadow')};`].join('\n');
};

const css = `/*
 * TM Falcon design tokens. ${NOTE}
 *
 * 1. Primitives: the raw palette. Never use these in a component.
 * 2. Semantic tokens: the only colours a component uses. They change with the theme.
 *
 * Theme: put class="dark" on <html> for dark, which is the Falcon default. Without it the page is light.
 */
:root {
${Object.entries(tokens.primitives).map(([name, value]) => `  ${variable(name)}: ${cssColor(value)};`).join('\n')}

  --radius-control: 6px;
  --radius-panel: 8px;
  --font-sans: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  --font-mono: 'Geist Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}

:root,
.theme_light,
[data-theme='light'] {
${theme('light')}
}

.dark,
.theme_dark,
[data-theme='dark'] {
${theme('dark')}
}
`;

const v3 = `/**
 * TM Falcon preset for Tailwind CSS v3. ${NOTE}
 *
 *   // tailwind.config.js
 *   module.exports = { presets: [require('./falcon-tailwind-v3.cjs')], content: [...] }
 */
const plugin = require('tailwindcss/plugin');

/** Keeps classes such as bg-primary/10 working with CSS variables. */
const token = (name) => \`color-mix(in srgb, var(\${name}) calc(<alpha-value> * 100%), transparent)\`;

const typeScale = {
${tokens.type.map((t) => `  ${t.size}: ${t.lineHeight}, // ${t.role}`).join('\n')}
};

module.exports = {
  darkMode: ['class', '.dark'],
  theme: {
    extend: {
      colors: {
${colors.map((t) => `        '${leaf(t.name)}': token('${t.css}'),`).join('\n')}
      },
      borderColor: { DEFAULT: 'var(--border)' },
      ringColor: { DEFAULT: 'var(--ring)' },
      borderRadius: { sm: '4px', md: 'var(--radius-control)', lg: 'var(--radius-panel)' },
      boxShadow: { xs: 'var(--shadow_xs)', overlay: 'var(--overlay-shadow)' },
      fontFamily: { sans: 'var(--font-sans)', mono: 'var(--font-mono)' },
    },
  },
  plugins: [
    plugin(({ addUtilities }) => {
      addUtilities(
        Object.fromEntries(
          Object.entries(typeScale).map(([size, lineHeight]) => [
            \`.type-\${size}\`,
            { fontSize: \`\${Number(size) / 16}rem\`, lineHeight: String(lineHeight) },
          ]),
        ),
      );
    }),
  ],
};
`;

const v4 = `/*
 * TM Falcon theme for Tailwind CSS v4. ${NOTE}
 *
 *   @import "tailwindcss";
 *   @import "./falcon-tokens.css";
 *   @import "./falcon-tailwind-v4.css";
 */
@custom-variant dark (&:where(.dark, .dark *));

@theme inline {
${colors.map((t) => `  --color-${leaf(t.name)}: var(${t.css});`).join('\n')}

  --radius-sm: 4px;
  --radius-md: var(--radius-control);
  --radius-lg: var(--radius-panel);
  --shadow-xs: var(--shadow_xs);
  --shadow-overlay: var(--overlay-shadow);
  --font-sans: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  --font-mono: 'Geist Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}

@layer base {
  *,
  ::before,
  ::after {
    border-color: var(--border);
  }
}

${tokens.type.map((t) => `@utility type-${t.size} {\n  font-size: ${t.size / 16}rem;\n  line-height: ${t.lineHeight};\n}`).join('\n\n')}
`;

/** Light values that differ from the CSS before this package (commit 0458118). Dark has no change. */
const LIGHT_BEFORE = {
  '--placeholder': '#64748B', '--disabled': 'not set', '--icon-default': '#64748B', '--icon-inactive': '#94A3B8', '--input': '#DDE3EE',
  '--status-online-tint': 'rgba(22, 107, 55, 0.10)', '--status-online-border': 'rgba(22, 107, 55, 0.28)',
  '--status-offline-tint': 'rgba(185, 28, 28, 0.10)', '--status-offline-border': 'rgba(185, 28, 28, 0.25)',
  '--status-stale-tint': 'rgba(79, 93, 117, 0.10)', '--status-stale-border': 'rgba(79, 93, 117, 0.28)',
  '--status-warning': '#9A4A08', '--status-warning-tint': 'rgba(154, 74, 8, 0.10)', '--status-warning-border': 'rgba(154, 74, 8, 0.28)',
  '--status-info-tint': 'rgba(3, 105, 161, 0.10)', '--status-info-border': 'rgba(3, 105, 161, 0.25)',
  '--severity-critical-tint': 'rgba(185, 28, 28, 0.10)', '--severity-high': '#AE3A0A', '--severity-high-tint': 'rgba(174, 58, 10, 0.10)',
  '--severity-medium': '#9A4A08', '--severity-medium-tint': 'rgba(154, 74, 8, 0.10)', '--severity-low-tint': 'rgba(3, 105, 161, 0.10)',
};

const value = (token, mode) => cssColor(tokens.primitives[token[mode]]);
const table = (g) => [`### ${title(g)}`, '', '| Class | CSS variable | Dark | Light | Use for |', '| --- | --- | --- | --- | --- |',
  ...tokens.semantic.filter((t) => group(t.name) === g).map((t) => `| ${classOf(t).split(' ').map((c) => `\`${c}\``).join(', ')} | \`${t.css}\` | \`${value(t, 'dark')}\` | \`${value(t, 'light')}\` | ${t.use} |`), ''].join('\n');

const readme = `# TM Falcon design tokens

Colours, type, radius and shadow for the Falcon console, in dark and light. The values are the same as the
Figma file (page "UI Style Guide"). ${NOTE}

| File | What it is |
| --- | --- |
| \`falcon-tokens.css\` | All CSS variables for both themes. Always needed. |
| \`falcon-tailwind-v3.cjs\` | Preset for Tailwind CSS v3. |
| \`falcon-tailwind-v4.css\` | Theme for Tailwind CSS v4. |
| \`preview.html\` | Open it in a browser to see every colour in both themes and copy its class. |

## Install

Check your version with \`npm ls tailwindcss\`, then follow one of the two.

### Tailwind v3

\`\`\`css
/* main CSS file, before the @tailwind lines */
@import './falcon-tokens.css';
@tailwind base;
@tailwind components;
@tailwind utilities;
\`\`\`

\`\`\`js
// tailwind.config.js
module.exports = {
  presets: [require('./falcon-tailwind-v3.cjs')],
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
};
\`\`\`

### Tailwind v4

\`\`\`css
@import 'tailwindcss';
@import './falcon-tokens.css';
@import './falcon-tailwind-v4.css';
\`\`\`

### Both versions

1. Install the fonts: \`npm i @fontsource/inter @fontsource/geist-mono\`, then import weights 400, 500, 600 and 700 of each.
2. Set the default theme: \`<html class="dark">\`. Remove the class for light.
3. Set the page: \`<body class="bg-background text-foreground font-sans">\`.
4. Remove your own definitions of the same names. A colour left in your \`tailwind.config\` wins over the preset, and a variable in a CSS file loaded later wins over \`falcon-tokens.css\`.
5. If staging started from the prototype's \`tailwind.config.ts\`, three things look different after this, as designed: \`text-primary\` and \`border-primary\` become the action blue (they were the text and border colour), and opacity classes such as \`bg-primary/10\` now show a colour (they had no effect). For plain text use \`text-foreground\`, for plain borders \`border-border\`.

## Rules

1. Use only the classes below. No hex values, no Tailwind palette classes such as \`text-red-500\`, and no primitives such as \`var(--neutral-void)\` in a component.
2. Do not write \`dark:\` for colour. The tokens already follow the theme.
3. A status or risk colour always comes with a label or an icon.
4. Use Inter for text and Geist Mono for ids, numbers, times and code.
5. Change a colour in the design first, then replace these files. Do not edit a value here.

## Example

\`\`\`html
<section class="rounded-xl border border-border bg-card p-4 shadow-xs">
  <h3 class="text-sm font-semibold text-foreground">Device</h3>
  <p class="text-xs text-muted-foreground">Last seen <span class="font-mono">09:41</span></p>
  <span class="my-3 inline-block rounded-md border border-status-online-border bg-status-online-tint px-2 py-1 text-xs text-status-online">Online</span>
  <button class="block h-10 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground">Open event</button>
</section>
\`\`\`

## Colours

${GROUPS.map(table).join('\n')}
## Type

\`type-{size}\` sets size and line height. Add \`font-normal\`, \`font-medium\`, \`font-semibold\` or \`font-bold\`, and \`font-mono\` for Geist Mono.

| Class | Size | Line height | Figma name |
| --- | --- | --- | --- |
${tokens.type.map((t) => `| \`type-${t.size}\` | ${t.size}px | ${t.lineHeight} | ${t.role} |`).join('\n')}

## Radius

| Class | Size |
| --- | --- |
${tokens.radius.map((r) => `| \`rounded-${r.tailwind}\` | ${r.px === 9999 ? 'full' : `${r.px}px`} |`).join('\n')}

## What changed

Compared with the CSS in the prototype before this package (commit 0458118). No dark value changed.

| Light variable | Before | Now |
| --- | --- | --- |
${Object.entries(LIGHT_BEFORE).map(([name, before]) => `| \`${name}\` | \`${before}\` | \`${value(tokens.semantic.find((t) => t.css === name), 'light')}\` |`).join('\n')}

Fonts changed from Inter Variable to Inter, and the mono font is now Geist Mono.
`;

const escape = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;');
const row = (t) => `<tr data-find="${escape(`${t.name} ${classOf(t)} ${t.css} ${t.use} ${value(t, 'dark')} ${value(t, 'light')}`.toLowerCase())}">
<td><span class="swatch dark"><i style="background:var(${variable(t.dark)})"></i></span></td><td><span class="swatch theme_light"><i style="background:var(${variable(t.light)})"></i></span></td>
<td>${classOf(t).split(' ').map((c) => `<button type="button" data-copy="${c}">${c}</button>`).join(' ')}</td><td><button type="button" data-copy="var(${t.css})">${t.css}</button></td>
<td class="mono">${value(t, 'dark')}</td><td class="mono">${value(t, 'light')}</td><td>${escape(t.use)}</td></tr>`;

const preview = `<!doctype html>
<html lang="en" class="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>TM Falcon design tokens</title>
<!-- ${NOTE} -->
<style>
${css}
* { box-sizing: border-box; }
body { margin: 0; background: var(--background); color: var(--foreground); font: 400 14px/1.45 var(--font-sans); }
main { max-width: 1280px; margin: 0 auto; padding: 40px 24px 80px; }
h1 { margin: 0 0 8px; font-size: 32px; line-height: 1.3; font-weight: 600; }
h2 { margin: 40px 0 12px; font-size: 20px; line-height: 1.4; font-weight: 600; }
p { margin: 0; max-width: 65ch; text-wrap: pretty; color: var(--muted-foreground); }
.bar { position: sticky; top: 0; z-index: 1; display: flex; gap: 12px; align-items: end; flex-wrap: wrap; padding: 16px 0; margin-top: 16px; background: var(--background); border-bottom: 1px solid var(--border); }
label { display: grid; gap: 4px; flex: 1 1 260px; max-width: 420px; font-size: 12px; font-weight: 500; color: var(--muted-foreground); }
input { height: 40px; padding: 0 12px; font: inherit; font-size: 14px; color: var(--foreground); background: var(--card); border: 1px solid var(--input); border-radius: 8px; }
#theme { height: 40px; padding: 0 16px; font: 500 14px var(--font-sans); color: var(--primary-foreground); background: var(--primary); border: 0; border-radius: 6px; cursor: pointer; }
.wrap { overflow-x: auto; background: var(--card); border: 1px solid var(--border); border-radius: 12px; }
table { width: 100%; min-width: 1080px; table-layout: fixed; border-collapse: collapse; font-size: 12px; }
th:nth-child(-n+2) { width: 64px; }
th:nth-child(3) { width: 250px; }
th:nth-child(4) { width: 230px; }
th:nth-child(5), th:nth-child(6) { width: 190px; }
input::placeholder { color: var(--placeholder); opacity: 1; }
th, td { padding: 10px 12px; text-align: left; border-bottom: 1px solid var(--border); }
th { font-weight: 500; color: var(--muted-foreground); background: var(--muted); white-space: nowrap; }
tr:last-child td { border-bottom: 0; }
.mono, td button { font-family: var(--font-mono); font-size: 12px; white-space: nowrap; }
td button { padding: 4px 6px; margin: -4px 0 -4px -6px; color: var(--foreground); background: none; border: 0; border-radius: 4px; cursor: copy; }
td button:hover { background: var(--muted); }
button:focus-visible, input:focus-visible { outline: 2px solid var(--primary); outline-offset: 2px; }
.swatch { display: block; width: 40px; height: 28px; overflow: hidden; background: var(--card); border: 1px solid var(--border-strong); border-radius: 6px; }
.swatch i { display: block; height: 100%; }
#status { min-height: 20px; font-size: 12px; color: var(--muted-foreground); }
</style>
</head>
<body>
<main>
<h1>TM Falcon design tokens</h1>
<p>Every colour with its Tailwind class and CSS variable. Click a class or variable to copy it.</p>
<div class="bar"><label>Find a token<input id="find" type="search" placeholder="card, primary, #2F6FED"></label><button id="theme" type="button">Switch to light</button><span id="status" role="status"></span></div>
${GROUPS.map((g) => `<section><h2>${title(g)}</h2><div class="wrap"><table><thead><tr><th>Dark</th><th>Light</th><th>Class</th><th>CSS variable</th><th>Dark value</th><th>Light value</th><th>Use for</th></tr></thead><tbody>
${tokens.semantic.filter((t) => group(t.name) === g).map(row).join('\n')}
</tbody></table></div></section>`).join('\n')}
</main>
<script>
const status = document.getElementById('status');
document.getElementById('theme').addEventListener('click', (event) => {
  const dark = document.documentElement.classList.toggle('dark');
  event.currentTarget.textContent = dark ? 'Switch to light' : 'Switch to dark';
});
document.getElementById('find').addEventListener('input', (event) => {
  const query = event.target.value.trim().toLowerCase();
  let count = 0;
  for (const section of document.querySelectorAll('section')) {
    let shown = 0;
    for (const row of section.querySelectorAll('tbody tr')) { row.hidden = !row.dataset.find.includes(query); if (!row.hidden) shown += 1; }
    section.hidden = shown === 0;
    count += shown;
  }
  status.textContent = query ? count + (count === 1 ? ' token' : ' tokens') : '';
});
document.addEventListener('click', async (event) => {
  const button = event.target.closest('[data-copy]');
  if (!button) return;
  try { await navigator.clipboard.writeText(button.dataset.copy); status.textContent = 'Copied ' + button.dataset.copy; }
  catch { getSelection().selectAllChildren(button); status.textContent = 'Press Ctrl or Cmd + C to copy'; }
});
</script>
</body>
</html>
`;

export const OUTPUT = { 'README.md': readme, 'falcon-tokens.css': css, 'falcon-tailwind-v3.cjs': v3, 'falcon-tailwind-v4.css': v4, 'preview.html': preview };

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const folder = join(DESIGN, 'handoff');
  mkdirSync(folder, { recursive: true });
  for (const [name, content] of Object.entries(OUTPUT)) writeFileSync(join(folder, name), content);
  const zip = join(DESIGN, 'falcon-design-tokens.zip');
  rmSync(zip, { force: true });
  execFileSync('zip', ['-qj', zip, ...Object.keys(OUTPUT).map((name) => join(folder, name))]);
  console.log(`Built ${Object.keys(OUTPUT).length} files and falcon-design-tokens.zip in docs/design-system.`);
}
