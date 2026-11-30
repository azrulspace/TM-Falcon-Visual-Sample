import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const directory = fileURLToPath(new URL('../dist/assets/', import.meta.url));
for (const file of readdirSync(directory).filter(name => name.endsWith('.js'))) {
  const content = readFileSync(join(directory, file), 'utf8');
  if (content.includes('falcon-tags-preview-v1') || content.includes('starting-0') || content.includes('Missing asset identifier') || content.includes('Pending tag not found.')) {
    throw new Error(`Tag preview data leaked into the production bundle: ${file}`);
  }
}
console.log('Tag preview adapter and fixtures excluded from production build.');
