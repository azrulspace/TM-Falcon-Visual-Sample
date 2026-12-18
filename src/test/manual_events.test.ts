import test from 'node:test';
import assert from 'node:assert/strict';
import { runAllManualEventChecks, sampleManualInput } from '../features/manualEvents/manualEventChecks.ts';
import { manualActivityText, validateManualEvent } from '../features/manualEvents/rules.ts';
import { fromMytInput, toMytInput } from '../features/manualEvents/time.ts';

const NOW = new Date('2026-12-02T09:35:00+08:00');

test('manual event checks M1 to M16', async () => {
  for (const result of await runAllManualEventChecks(NOW)) assert.equal(result.detail, 'Pass', `${result.id}: ${result.label}`);
});

test('a complete form has no errors, and a long description is refused', () => {
  assert.deepEqual(validateManualEvent(sampleManualInput(NOW), NOW), {});
  assert.ok(validateManualEvent({ ...sampleManualInput(NOW), description: 'x'.repeat(501) }, NOW).description);
});

test('the activity text is the first 100 characters of the description', () => {
  assert.equal(manualActivityText('Cable cut near the pole. Two people left.'), 'Cable cut near the pole. Two people left.');
  assert.equal(manualActivityText('   '), 'Manual report');
  assert.equal(manualActivityText('x'.repeat(150)).length, 100);
});

test('form times are read and written in MYT', () => {
  assert.equal(toMytInput(new Date('2026-12-02T01:15:00Z')), '2026-12-02T09:15');
  assert.equal(fromMytInput('2026-12-02T09:15'), '2026-12-02T01:15:00.000Z');
  assert.equal(fromMytInput(''), '');
});
