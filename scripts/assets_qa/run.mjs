// Runs every asset walk in turn. Start the dev server first, then:
//   ASSETS_URL=http://localhost:5173 PLAYWRIGHT_MODULE=/path/to/playwright-core/index.mjs node scripts/assets_qa/run.mjs
import { spawnSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const walks = ['asset_tab', 'cable_tab', 'second_tab', 'protection', 'categories', 'feature_states', 'import', 'asset_tags', 'asset_detail', 'connections', 'prototype_tools', 'keyboard'];
const results = [];
for (const walk of walks) {
  const run = spawnSync(process.execPath, [fileURLToPath(new URL(`./${walk}.mjs`, import.meta.url))], { encoding: 'utf8', env: process.env });
  const lines = (run.stdout ?? '').split('\n');
  const passed = lines.filter((line) => line.startsWith('PASS')).length;
  const failed = lines.filter((line) => line.startsWith('FAIL'));
  results.push({ walk, passed, failed, completed: run.status === 0 });
  console.log(`${run.status === 0 ? 'PASS' : 'FAIL'} ${walk}: ${passed} checks passed, ${failed.length} failed`);
  if (run.status !== 0) console.log(failed.join('\n'), (run.stderr ?? '').slice(0, 800));
}
await mkdir('qa/assets', { recursive: true });
await writeFile('qa/assets/assets_results.json', JSON.stringify(results, null, 2));
if (results.some((result) => !result.completed)) process.exit(1);
