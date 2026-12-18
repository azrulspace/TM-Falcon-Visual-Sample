/**
 * Style guard. Counts every use of a forbidden style per file and compares it with
 * docs/design-system/style-baseline.json. Old files may keep what they have, but no file may get worse
 * and a new file must be clean. `node --test` runs it (src/test/style_guard.test.ts).
 *
 *   node scripts/style_guard.mjs           list the files that broke a rule
 *   node scripts/style_guard.mjs --lower   save lower counts after a clean up (it never raises one)
 */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const BASELINE = join(ROOT, 'docs/design-system/style-baseline.json');
const TOKENS = join(ROOT, 'docs/design-system/tokens.json');

const PREFIX = '(?:bg|text|border|ring|fill|stroke|from|via|to|outline|divide|decoration|placeholder|shadow|accent|caret)';
const TOKEN = '(?:background|foreground|card|popover|primary|secondary|muted|accent|destructive|border|input|ring|sidebar|status|severity|category)';
const HUES = 'slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose';

/** Rule name, pattern, and what to do instead. */
export const RULES = {
  hexColor: [/#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6})\b|-\[#[0-9a-fA-F]{3,4}\]/g, 'Use a colour token, for example bg-card.'],
  tailwindPalette: [new RegExp(`\\b${PREFIX}-(?:${HUES})-\\d{2,3}\\b`, 'g'), 'Use a status, severity, category or action token.'],
  primitive: [new RegExp(`\\b${PREFIX}-neutral-(?:void|carbon|obsidian|graphite|smoke|ash|fog|mist|bone|paper)\\b`, 'g'), 'Primitives do not follow the theme. Use a semantic token.'],
  tokenOpacity: [new RegExp(`\\b${PREFIX}-${TOKEN}(?:-[a-z]+)*/\\d+`, 'g'), 'Use a -tint token or a solid token.'],
  darkVariant: [/\bdark:/g, 'Tokens already follow the theme. Remove dark:.'],
  fontSize: [/\btext-\[[\d.]+(?:px|rem|em)\]|\btext-(?:base|lg|xl|3xl|4xl|5xl|6xl|7xl|8xl|9xl)\b/g, 'Use text-2xl, text-sm, text-xs or a type-{size} class.'],
  fontFamily: [/\bfont-\[|fontFamily:\s*['"`](?!var\()/g, 'Use font-sans (Inter) or font-mono (Geist Mono).'],
  glass: [/\bbackdrop-blur/g, 'Use a solid surface token.'],
};
const CSS_RULES = ['hexColor', 'glass'];
/** The only files that may hold raw colours. */
const COLOR_SOURCES = ['src/styles/primitives.css', 'src/styles/palette.css'];

const FORBIDDEN_PACKAGES = /^(?:@mui\/|@emotion\/|styled-components|@chakra-ui\/|@mantine\/|antd$|@headlessui\/|bootstrap|react-bootstrap|react-icons|@heroicons\/|@tabler\/icons|@fortawesome\/|@phosphor-icons\/|@fontsource-variable\/)|^@fontsource\/(?!inter$|geist-mono$)/;

function files(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return path.endsWith('src/test') ? [] : files(path);
    return /\.(?:tsx?|css)$/.test(entry.name) ? [path] : [];
  });
}

/** Counts per file, only files with at least one use. */
export function scan() {
  const result = {};
  for (const path of files(join(ROOT, 'src'))) {
    const name = relative(ROOT, path).replaceAll('\\', '/');
    if (COLOR_SOURCES.includes(name)) continue;
    const source = readFileSync(path, 'utf8');
    for (const [rule, [pattern]] of Object.entries(RULES)) {
      if (name.endsWith('.css') && !CSS_RULES.includes(rule)) continue;
      const count = source.match(pattern)?.length ?? 0;
      if (count) (result[name] ??= {})[rule] = count;
    }
  }
  return result;
}

export const tokensHash = () => createHash('sha256').update(readFileSync(TOKENS)).digest('hex');
export const readBaseline = () => JSON.parse(readFileSync(BASELINE, 'utf8'));

/** One line per file and rule that is above the saved count. */
export function findViolations(now = scan(), allowed = readBaseline().files) {
  return Object.entries(now).flatMap(([file, rules]) =>
    Object.entries(rules)
      .filter(([rule, count]) => count > (allowed[file]?.[rule] ?? 0))
      .map(([rule, count]) => `${file}: ${rule} ${count}, allowed ${allowed[file]?.[rule] ?? 0}. ${RULES[rule][1]}`));
}

export function findForbiddenPackages() {
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  return Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }).filter((name) => FORBIDDEN_PACKAGES.test(name));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const now = scan();
  if (!existsSync(BASELINE)) {
    writeFileSync(BASELINE, `${JSON.stringify({ tokensSha256: tokensHash(), files: now }, null, 1)}\n`);
    console.log('Baseline created.');
  } else {
    const violations = [...findViolations(now), ...findForbiddenPackages().map((name) => `package.json: ${name} is not part of the stack.`)];
    if (violations.length) {
      console.error(violations.join('\n'));
      process.exitCode = 1;
    } else if (process.argv.includes('--lower')) {
      writeFileSync(BASELINE, `${JSON.stringify({ ...readBaseline(), files: now }, null, 1)}\n`);
      console.log('Baseline lowered.');
    } else console.log('Style guard passed.');
  }
}
