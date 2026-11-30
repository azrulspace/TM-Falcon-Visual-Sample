import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Strings that only exist in the local tags and assets adapters and their seeds.
// If any appears in the production bundle, the prototype data leaked.
const markers = ['tag_fence_damage', 'audit_seed_', 'Repeated monkey activity near the cable.', 'Detection can only use an existing active tag.', 'BRA-KLG 144C_J_A', 'BIG_NEPS_JNT_DATA'];
const directory = fileURLToPath(new URL('../dist/assets/', import.meta.url));
for (const file of readdirSync(directory).filter((name) => name.endsWith('.js'))) {
  const content = readFileSync(join(directory, file), 'utf8');
  const leaked = markers.find((marker) => content.includes(marker));
  if (leaked) throw new Error(`Tag preview data leaked into the production bundle: ${file} contains "${leaked}"`);
}
console.log('Tag preview adapter and seed excluded from production build.');
