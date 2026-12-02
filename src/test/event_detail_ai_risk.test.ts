import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runEventDetailChecks } from '../data/eventDetailChecks.ts';
import { aiRecordOf, aiSectionModel } from '../data/eventAiRules.ts';

for (const result of runEventDetailChecks(new Date('2026-12-02T09:35:00+08:00'))) {
  test(`${result.id}: ${result.label}`, () => {
    assert.equal(result.detail, 'Pass');
  });
}

test('aiSectionModel: a bad probability or confidence hides only that row', () => {
  const m = aiSectionModel(aiRecordOf({ 'ai.status': 'done', 'ai.riskLevel': 'Low', 'ai.probabilities': 'x', 'ai.confidence': '2', 'ai.model': 'm', 'ai.summary': 'Low risk. Fine.', 'ai.summaryModel': 's' }))!;
  assert.deepEqual(m.rows.map((r) => r.label), ['Risk model', 'Summary model']);
});

test('D7: the event page and the case page render the same AI risk section', () => {
  assert.match(readFileSync('src/components/events/detail/DetectionSpecificationCard.tsx', 'utf8'), /<AiRiskSection/);
  assert.match(readFileSync('src/components/cases/detail/CaseSourceEventCard.tsx', 'utf8'), /<AiRiskSection/);
});

test('style contract: AI risk and vendor data use the 24, 14 and 12 sizes and no hex colours', () => {
  for (const file of ['src/components/common/AiRiskSection.tsx', 'src/components/events/detail/VendorDataCard.tsx', 'src/components/events/detail/DetectionSpecificationCard.tsx']) {
    const source = readFileSync(file, 'utf8');
    assert.doesNotMatch(source, /text-(?:base|lg|xl|\[\d+px\])|#[0-9a-fA-F]{3,6}\b|shadow-(?:sm|md|lg|xl)/, file);
  }
});
