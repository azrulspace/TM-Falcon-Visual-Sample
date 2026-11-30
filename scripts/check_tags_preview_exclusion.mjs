import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const directory = fileURLToPath(new URL('../dist/assets/', import.meta.url));
for (const file of readdirSync(directory).filter(name => name.endsWith('.js'))) {
  const content = readFileSync(join(directory, file), 'utf8');
  if (content.includes('falcon-tags-preview-v1') || content.includes('starting-0')) {
    throw new Error(`Tag preview data leaked into the production bundle: ${file}`);
  }
}
console.log('Tag preview data excluded from production build.');
