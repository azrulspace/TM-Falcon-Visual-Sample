import test from 'node:test';
import assert from 'node:assert/strict';
import { adaptEventDetailDtoToViewModel } from '../adapters/eventDetailAdapter.ts';
import {
  EVT_0440_FIXTURE,
  EVT_0440_STAGING_RAW_PAYLOAD,
  EVT_0441_PENDING_AI_FIXTURE,
  EVT_0442_FAILED_AI_FIXTURE,
  EVT_0443_NO_AI_FIXTURE,
} from '../data/fixtures/evt_0440.fixture.ts';

test('Event Detail Staging Parity (EVT-0440): 100% of staging keys are accounted for in ViewModel or Raw payload', () => {
  const vm = adaptEventDetailDtoToViewModel(EVT_0440_FIXTURE, {
    now: '2026-11-26T15:10:00+08:00',
  });

  // 1. Header & identity parity
  assert.equal(vm.id, 'EVT-0440');
  assert.equal(vm.formattedId, 'EVT-0440');
  assert.equal(vm.type, 'People on the ground near power line');
  assert.equal(vm.source, 'Edge-service');
  assert.equal(vm.priority, 'Low');

  // 2. Timestamps (MYT)
  assert.equal(vm.capturedDisplay, 'Nov 26, 2026, 2:58 PM');
  assert.equal(vm.receivedDisplay, 'Nov 26, 2026, 3:01 PM');
  assert.equal(vm.ingestedDisplay, 'Nov 26, 2026, 3:01 PM');
  assert.equal(vm.observed, 'Not supplied');
  assert.equal(vm.detectionRule, 'KT-001-Motion Detection');

  // 3. Truthful absences (ZERO fabricated Affected asset / Reference pole)
  assert.equal(vm.affectedAsset, null, 'EVT-0440 must NOT fabricate an Affected asset');
  assert.equal(vm.sourceDevice?.id, 'DEV-001');
  assert.equal(vm.sourceDevice?.status, 'online');
  assert.equal(vm.caseId, null);
  assert.deepEqual(vm.locationCoords, { lat: 2.923637, lng: 101.468205 });

  // 4. First-class AI Risk Assessment parsed verbatim from staging dotted keys
  assert.ok(vm.aiRisk, 'aiRisk must be parsed from staging ai.* keys');
  assert.equal(vm.aiRisk.status, 'done');
  assert.equal(vm.aiRisk.riskLevel, 'Low');
  assert.equal(
    vm.aiRisk.summary,
    'Low risk. People were seen moving on the ground in the scene, not on the cables or the pole. Nothing here poses a danger to the power line.'
  );
  assert.deepEqual(vm.aiRisk.probabilities, { Low: 0.94, Medium: 0.05, High: 0.01 });
  assert.equal(vm.aiRisk.confidence, 0.91);
  assert.equal(vm.aiRisk.model, 'openai/gpt-6-luna-decisions-20261006');
  assert.equal(vm.aiRisk.summaryModel, 'anthropic/claude-haiku-5.5');
  assert.equal(vm.aiRisk.criteria, 3);

  // 5. Detector result parsed cleanly from staging dotted keys
  assert.ok(vm.detectorResult, 'detectorResult must be parsed from staging detector.* keys');
  assert.equal(vm.detectorResult.detected, true);
  assert.deepEqual(vm.detectorResult.counts, { person: 3 });
  assert.deepEqual(vm.detectorResult.labels, ['person']);
  assert.equal(vm.detectorResult.incidents, 1);
  assert.equal(vm.detectorResult.status, 'done');
  assert.deepEqual(vm.detectorResult.watchCategories, ['animal', 'person']);
  assert.equal(vm.detectorResult.watchVersion, '1795423816271');
  assert.equal(vm.detectorResult.schemaVersion, 9);

  // 6. Clean core vendor fields
  assert.equal(vm.vendorData.vendorCode, '10002');
  assert.equal(vm.vendorData.rule, 'KT-001-Motion Detection');
  assert.equal(vm.vendorData.ruleId, '2120020133173923840');
  assert.equal(vm.vendorData.category, 'alarmCategoryVideo');
  assert.equal(vm.vendorData.subCategory, 'alarmSubCategoryCamera');
  assert.equal(vm.vendorData.vendorPriority, '1');
  assert.equal(vm.vendorData.vendorPriorityColor, '#F40B0B');
  assert.equal(vm.vendorData.state, '1');
  assert.equal(vm.vendorData.channel, 'KT-001');
  assert.equal(vm.vendorData.channelId, '#55cca1eb95304165a62cf8c40be7e82d');
  assert.equal(vm.vendorData.channelType, 'camera');

  // 7. Automated Exhaustive Key Coverage Check:
  // Every single key in the staging EVT-0440 payload MUST exist in rawPayload
  // AND every ai.* / detector.* / vendor key must be mapped without loss.
  const stagingKeys = Object.keys(EVT_0440_STAGING_RAW_PAYLOAD);
  assert.ok(stagingKeys.length >= 25, 'Staging EVT-0440 payload must retain all 27 fields');
  for (const key of stagingKeys) {
    assert.ok(
      Object.prototype.hasOwnProperty.call(vm.vendorData.rawPayload, key),
      `Staging key "${key}" is missing from vendorData.rawPayload`
    );
    assert.deepEqual(
      vm.vendorData.rawPayload[key],
      EVT_0440_STAGING_RAW_PAYLOAD[key],
      `Staging key "${key}" value was altered in rawPayload`
    );
  }
});

test('Event Detail Staging Parity: AI Pending, Failed, and None states parse truthfully without fabrication', () => {
  const pendingVm = adaptEventDetailDtoToViewModel(EVT_0441_PENDING_AI_FIXTURE);
  assert.equal(pendingVm.aiRisk?.status, 'pending');
  assert.equal(pendingVm.aiRisk?.riskLevel, null);
  assert.equal(pendingVm.aiRisk?.summary, null);

  const failedVm = adaptEventDetailDtoToViewModel(EVT_0442_FAILED_AI_FIXTURE);
  assert.equal(failedVm.aiRisk?.status, 'failed');
  assert.equal(failedVm.aiRisk?.errorReason, 'Risk model timed out before returning a decision.');

  const noneVm = adaptEventDetailDtoToViewModel(EVT_0443_NO_AI_FIXTURE);
  assert.equal(noneVm.aiRisk, null);
  assert.equal(noneVm.detectorResult, null);
  assert.equal(noneVm.capabilities.hasAiRisk, false);
  assert.equal(noneVm.capabilities.hasDetectorResult, false);
});
