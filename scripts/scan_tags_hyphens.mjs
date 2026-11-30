// Text scan for the tags runs.
// Flags any em dash or en dash, and any hyphen used in written text:
// comments, markdown prose, JSX text and string literals that read like a sentence.
// Code tokens (class names, CSS variables, identifiers, data ids such as EVT 0001 written with a hyphen) are ignored.
// Usage: node scripts/scan_tags_hyphens.mjs [files...]
// Without arguments it scans the tags feature, the tag pages and docs/tags.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';
import { execFileSync } from 'node:child_process';

const defaults = ['src/features/tags', 'src/pages/TagManagement.tsx', 'docs/tags', 'scripts/scan_tags_hyphens.mjs'];

function walk(target, out) {
  if (!existsSync(target)) return;
  if (statSync(target).isDirectory()) {
    for (const name of readdirSync(target)) walk(join(target, name), out);
  } else if (['.ts', '.tsx', '.md', '.mjs'].includes(extname(target))) out.push(target);
}

// --since <ref> limits the scan to lines added since that git ref (for files edited, not written).
const args = process.argv.slice(2);
const sinceIndex = args.indexOf('--since');
const since = sinceIndex >= 0 ? args.splice(sinceIndex, 2)[1] : null;
const files = [];
for (const item of args.length ? args : defaults) walk(item, files);
const addedLines = new Map();
if (since) {
  for (const file of files) {
    const diff = execFileSync('git', ['diff', '-U0', since, '--', file], { encoding: 'utf8' });
    const lines = new Set();
    let current = 0;
    for (const row of diff.split('\n')) {
      const hunk = row.match(/^@@ .* \+(\d+)(?:,(\d+))? @@/);
      if (hunk) current = Number(hunk[1]);
      else if (row.startsWith('+') && !row.startsWith('+++')) lines.add(current++);
      else if (!row.startsWith('-')) current++;
    }
    addedLines.set(file, lines);
  }
}

const dataId = /\b[A-Z]{2,}(?:_[A-Z0-9]+)?-\d+\b|\b[a-z]{2}-[A-Z]{2}\b/g;
const codeToken = /^[!a-z0-9@:[\]()/._%#&>=*,'"+~?-]+$/;
const proseHyphen = /[A-Za-z]-[A-Za-z]|\s-\s|\s-$|^-\s/;

function prose(text) {
  const cleaned = text.replace(dataId, 'ID').replace(/`[^`]*`/g, 'CODE');
  if (/[\u2013\u2014]/.test(cleaned)) return true;
  if (!proseHyphen.test(cleaned)) return false;
  const tokens = cleaned.trim().split(/\s+/);
  // A string made only of lowercase code tokens is a class list, an id or a key.
  if (tokens.every((token) => codeToken.test(token))) {
    const words = tokens.filter((token) => /^[a-z]+(?:-[a-z]+)+$/.test(token));
    const english = /\b(?:the|and|to|of|is|on|in|a|for|with|this|that|by|it)\b/.test(cleaned);
    return english && words.length > 0;
  }
  return true;
}

const findings = [];
for (const file of files) {
  const lines = readFileSync(file, 'utf8').split('\n');
  const isMarkdown = file.endsWith('.md');
  let inFence = false;
  lines.forEach((line, index) => {
    if (since && !addedLines.get(file)?.has(index + 1)) return;
    const report = (text) => findings.push(`${file}:${index + 1}: ${text.trim().slice(0, 120)}`);
    if (/[\u2013\u2014]/.test(line)) return report(line);
    if (isMarkdown) {
      if (line.trim().startsWith('```')) inFence = !inFence;
      if (inFence) return;
      if (/^\s*[-*+]\s/.test(line) && line.trim().startsWith('-')) return report(line);
      if (/^\s*\|?\s*-{3,}/.test(line)) return; // table divider
      if (prose(line)) report(line);
      return;
    }
    const comment = line.match(/(?:^|\s)(?:\/\/|\/\*|\*)\s?(.*)$/);
    if (comment && !line.includes('://') && prose(comment[1])) return report(line);
    const strings = line.match(/'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|`(?:[^`\\]|\\.)*`/g) || [];
    for (const literal of strings) {
      const body = literal.slice(1, -1).replace(/\$\{[^}]*\}/g, ' ');
      if (/[A-Z ]/.test(body) && prose(body)) return report(line);
    }
    const jsxText = line.match(/>([^<>{}]*[A-Za-z][^<>{}]*)</g) || [];
    for (const text of jsxText) if (prose(text.slice(1, -1))) return report(line);
  });
}

if (findings.length) {
  console.error(`Hyphen scan found ${findings.length} issue(s):`);
  for (const finding of findings) console.error('  ' + finding);
  process.exit(1);
}
console.log(`Hyphen scan passed for ${files.length} files.`);
