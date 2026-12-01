import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Strings that only exist in the local tags and assets adapters and their seeds.
// If any appears in the production bundle, the prototype data leaked.
const markers = ['tag_fence_damage', 'audit_seed_', 'Repeated monkey activity near the cable.', 'Detection can only use an existing active tag.', 'BRA-KLG 144C_J_A', 'BIG_NEPS_JNT_DATA'];
const directory = fileURLToPath(new URL('../dist/assets/', import.meta.url));
const bundle = readdirSync(directory)
  .filter((name) => name.endsWith('.js'))
  .map((name) => ({ name, content: readFileSync(join(directory, name), 'utf8') }));
const found = (marker) => bundle.find((file) => file.content.includes(marker));

// The demo build (build:demo) must carry the prototype data. Every other build must not.
if (process.argv.includes('--included')) {
  const missing = markers.filter((marker) => !found(marker));
  if (missing.length) throw new Error(`The demo bundle is missing prototype data: ${missing.join(', ')}`);
  console.log('Demo build includes the prototype adapters and seeds.');
} else {
  for (const marker of markers) {
    const file = found(marker);
    if (file) throw new Error(`Tag preview data leaked into the production bundle: ${file.name} contains "${marker}"`);
  }
  console.log('Tag preview adapter and seed excluded from production build.');
}
