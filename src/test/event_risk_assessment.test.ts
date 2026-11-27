import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  RISK_ADJUSTMENT_CONFIG,
  RISK_SEVERITY_TOKENS,
  computeRiskAdjustmentDiff,
  formatConfidencePct,
  formatDetectorCountsToChips,
  formatProbabilities,
  getEffectiveRiskLevel,
  validateRiskAdjustment,
} from '../lib/riskAssessment.ts';
import { formatEventSourceLabel } from '../lib/eventSourceLabels.ts';
import {
  getEventRiskPermissions,
  getRoleFromAccountLabel,
} from '../lib/permissions.ts';
import {
  LocalPersistentRiskAdapter,
  PreviewRiskAssessmentAdapter,
  RealRiskAssessmentAdapter,
  createRiskAssessmentAdapter,
  findNewerUnappliedAi,
  getCurrentHistoryEntryId,
  type StorageLike,
} from '../adapters/riskAssessmentAdapter.ts';
import { adaptEventDetailDtoToViewModel } from '../adapters/eventDetailAdapter.ts';
import { EVT_0440_FIXTURE } from '../data/fixtures/evt_0440.fixture.ts';

function createTestStorage(): StorageLike {
  const store = new Map<string, string>();
  return {
    getItem: (k) => (store.has(k) ? store.get(k)! : null),
    setItem: (k, v) => {
      store.set(k, v);
    },
    removeItem: (k) => {
      store.delete(k);
    },
  };
}

test('Stacked Probability Bar: proportional widths, 6px min floor on tiny segment, severity tokens, and missing/sum checks', () => {
  assert.equal(formatConfidencePct(0.91), '91%');
  assert.equal(formatConfidencePct(91), '91%');
  assert.equal(formatConfidencePct(null), null);
  assert.equal(formatProbabilities(null), null);

  // EVT-0440: Low 94%, Medium 5%, High 1% on 300px track -> High 1% gets 2% (6px) taken from Low
  const probs = formatProbabilities(
    { High: 0.01, Medium: 0.05, Low: 0.94 },
    { chosenLevel: 'Low', minVisiblePx: 6, referenceWidthPx: 300 }
  );
  assert.ok(probs);
  assert.equal(probs.summaryText, 'Low 94% · Medium 5% · High 1%');
  assert.deepEqual(
    probs.segments.map((s) => s.level),
    ['Low', 'Medium', 'High']
  );
  assert.equal(probs.segments[0].percent, 94, 'Text always shows true stored value');
  assert.equal(probs.segments[2].percent, 1, 'Text always shows true stored value');
  assert.equal(probs.segments[2].isMinWidthApplied, true, '1% segment receives minimum visible floor');
  assert.equal(probs.segments[2].visualWidthPct, 2, '6px / 300px = 2% visual floor');
  assert.equal(probs.segments[0].visualWidthPct, 93, 'Extra 1% borrowed from largest segment');
  assert.equal(probs.segments[0].isChosen, true);
  assert.equal(probs.segments[0].fillClass, RISK_SEVERITY_TOKENS.Low.fillClass);
  assert.equal(probs.segments[1].fillClass, RISK_SEVERITY_TOKENS.Medium.fillClass);
  assert.equal(probs.segments[2].fillClass, RISK_SEVERITY_TOKENS.High.fillClass);
  assert.equal(probs.doesNotSumTo100, false);
  assert.match(
    probs.ariaLabel,
    /Probability by risk level: Low 94 percent, Medium 5 percent, High 1 percent/
  );

  // Non-100% sum is preserved as stored and flagged
  const oddSum = formatProbabilities({ Low: 0.6, Medium: 0.2, High: 0.05 });
  assert.ok(oddSum);
  assert.equal(oddSum.totalPercent, 85);
  assert.equal(oddSum.doesNotSumTo100, true);
});

test('Shared Source Label Map (R9) & Detector Counts Chips', () => {
  assert.equal(formatEventSourceLabel('Edge-service'), 'Edge service');
  assert.equal(formatEventSourceLabel('edge_service'), 'Edge service');
  assert.equal(formatEventSourceLabel('Edge service'), 'Edge service');
  assert.equal(formatEventSourceLabel('Partner-feed'), 'Partner feed');

  const chips = formatDetectorCountsToChips({ person: 3, vehicle: 1 });
  assert.deepEqual(chips, [
    { label: 'person', count: 3, displayText: 'person · 3' },
    { label: 'vehicle', count: 1, displayText: 'vehicle · 1' },
  ]);
  assert.deepEqual(formatDetectorCountsToChips(null), []);
});

test('Effective Assessment Selection & Newer AI Not Applied Logic', () => {
  assert.deepEqual(getEffectiveRiskLevel({ aiLevel: 'Low', adjustedLevel: null }), {
    level: 'Low',
    source: 'ai',
  });
  assert.deepEqual(getEffectiveRiskLevel({ aiLevel: 'Low', adjustedLevel: 'Medium' }), {
    level: 'Medium',
    source: 'user',
  });
  assert.deepEqual(getEffectiveRiskLevel({ aiLevel: null, adjustedLevel: null }), {
    level: null,
    source: 'none',
  });

  const vm = adaptEventDetailDtoToViewModel(EVT_0440_FIXTURE);
  const storage = createTestStorage();
  const preview = new PreviewRiskAssessmentAdapter({ storage, delayMs: 0 });
  const reassessedState = preview.seedScenario(
    'EVT-0440',
    'adjusted_reassessed',
    vm.aiRisk,
    vm.captured
  );

  // User adjustment stays effective; newer High 70% AI entry is surfaced as unapplied
  assert.equal(reassessedState.adjustment?.riskLevel, 'Medium');
  assert.ok(reassessedState.newerAiUnapplied);
  assert.equal(reassessedState.newerAiUnapplied.riskLevel, 'High');
  assert.equal(reassessedState.newerAiUnapplied.confidence, 0.7);
  assert.equal(reassessedState.newerAiUnapplied.applied, false);

  // Only ONE history entry is marked Current (the active user_adjusted entry, NOT the unapplied AI entry)
  const currentId = getCurrentHistoryEntryId(reassessedState.adjustment, reassessedState.history);
  const currentEntry = reassessedState.history.find((h) => h.id === currentId);
  assert.equal(currentEntry?.kind, 'user_adjusted');

  // Once restored, the unapplied notice clears and original AI entry becomes Current
  const restoredState = preview.seedScenario('EVT-0440', 'restored', vm.aiRisk, vm.captured);
  assert.equal(restoredState.adjustment, null);
  assert.equal(findNewerUnappliedAi(restoredState.adjustment, restoredState.history), null);
  const restoredCurrentId = getCurrentHistoryEntryId(
    restoredState.adjustment,
    restoredState.history
  );
  const restoredCurrent = restoredState.history.find((h) => h.id === restoredCurrentId);
  assert.equal(restoredCurrent?.kind, 'ai_generated');
});

test('Risk Adjustment Validation: dirty check, required reason on level change, max length, optional reason on note-only', () => {
  const baselineNote = 'Low risk. People were seen moving on the ground.';

  const untouched = validateRiskAdjustment({
    selectedLevel: 'Low',
    baselineLevel: 'Low',
    note: baselineNote,
    baselineNote,
    reason: '',
  });
  assert.equal(untouched.isDirty, false);
  assert.equal(untouched.disabledReason, 'Change the level or the note first.');

  const missingReason = validateRiskAdjustment({
    selectedLevel: 'Medium',
    baselineLevel: 'Low',
    note: baselineNote,
    baselineNote,
    reason: '',
  });
  assert.equal(missingReason.isDirty, true);
  assert.equal(missingReason.isValid, false);
  assert.ok(missingReason.errors.reason);

  const shortReason = validateRiskAdjustment({
    selectedLevel: 'High',
    baselineLevel: 'Low',
    note: baselineNote,
    baselineNote,
    reason: 'Too short',
  });
  assert.equal(shortReason.isValid, false);
  assert.match(
    shortReason.errors.reason || '',
    new RegExp(String(RISK_ADJUSTMENT_CONFIG.minReasonLength))
  );

  const tooLongNote = validateRiskAdjustment({
    selectedLevel: 'Low',
    baselineLevel: 'Low',
    note: 'x'.repeat(RISK_ADJUSTMENT_CONFIG.maxNoteLength + 5),
    baselineNote,
    reason: '',
  });
  assert.equal(tooLongNote.isValid, false);
  assert.ok(tooLongNote.errors.note);

  const noteOnly = validateRiskAdjustment({
    selectedLevel: 'Low',
    baselineLevel: 'Low',
    note: 'Updated note text with same risk level.',
    baselineNote,
    reason: '',
  });
  assert.equal(noteOnly.isDirty, true);
  assert.equal(noteOnly.isValid, true);
});

test('Risk Adjustment Diff & Permissions', () => {
  const diff = computeRiskAdjustmentDiff({
    fromLevel: 'Low',
    toLevel: 'Medium',
    fromNote: 'Before text',
    toNote: 'After text',
    reason: 'Confirmed by field team.',
  });
  assert.equal(diff.levelChanged, true);
  assert.equal(diff.noteChanged, true);

  assert.equal(getRoleFromAccountLabel('Viewer (read-only)'), 'Viewer');
  const adminDisconnected = getEventRiskPermissions('Admin', { hasAdjustEndpoint: false });
  assert.equal(adminDisconnected.adjustDisabledReason, 'Adjusting is not available yet.');

  const viewer = getEventRiskPermissions('Viewer', { hasAdjustEndpoint: true });
  assert.equal(viewer.canAdjustRisk, false);
  assert.equal(viewer.canRestoreAiRisk, false);
});

test('RiskAssessmentAdapter: Default adapter is active & persists adjust (2 logs: user + AI), conflict, and restore without overwriting AI', async () => {
  const vm = adaptEventDetailDtoToViewModel(EVT_0440_FIXTURE);
  assert.ok(vm.aiRisk);

  // Default factory adapter has Adjust + Restore active
  const defaultAdapter = createRiskAssessmentAdapter(false);
  assert.equal(defaultAdapter.mode, 'real');
  assert.equal(defaultAdapter.capabilities.canAdjust, true);
  assert.equal(defaultAdapter.capabilities.canRestore, true);

  // Disconnected placeholder stub remains truthfully disabled when explicitly instantiated
  const stubAdapter = new RealRiskAssessmentAdapter();
  assert.equal(stubAdapter.capabilities.canAdjust, false);
  const stubAttempt = await stubAdapter.adjustRisk();
  assert.equal(stubAttempt.ok, false);
  assert.equal(stubAttempt.code, 'NOT_IMPLEMENTED');

  // LocalPersistentRiskAdapter persists 2 logs (user_adjusted + ai_generated) without isPreview flag
  const localStorageStub = createTestStorage();
  const localA = new LocalPersistentRiskAdapter({ storage: localStorageStub, delayMs: 0 });
  const initialLocal = await localA.getState('EVT-0440', vm.aiRisk, vm.captured);
  assert.equal(initialLocal.history.length, 1);
  assert.equal(initialLocal.history[0].kind, 'ai_generated');

  const localSaved = await localA.adjustRisk({
    eventId: 'EVT-0440',
    aiRisk: vm.aiRisk,
    capturedAt: vm.captured,
    riskLevel: 'High',
    note: 'Field crew confirmed ladder leaning near power line.',
    reason: 'Verified on site by field team; actual condition differs from AI assessment.',
    actor: 'Admin',
    actorRole: 'Admin',
    expectedVersion: 0,
  });
  assert.equal(localSaved.ok, true);
  if (!localSaved.ok) return;
  assert.equal(localSaved.adjustment.isPreview, false);
  assert.equal(localSaved.history.length, 2);
  assert.equal(localSaved.history[0].kind, 'user_adjusted');
  assert.equal(localSaved.history[0].isPreview, false);
  assert.equal(localSaved.history[1].kind, 'ai_generated');

  // Reload in fresh LocalPersistentRiskAdapter instance
  const localB = new LocalPersistentRiskAdapter({ storage: localStorageStub, delayMs: 0 });
  const localReloaded = await localB.getState('EVT-0440', vm.aiRisk, vm.captured);
  assert.equal(localReloaded.adjustment?.riskLevel, 'High');
  assert.equal(localReloaded.history.length, 2);

  // AC-17: Adding an assessment to an event with NO AI risk records previousLevel: null & 1 history entry
  const noAiAdded = await localA.adjustRisk({
    eventId: 'EVT-0258',
    aiRisk: null,
    capturedAt: '2026-10-20T16:28:00+08:00',
    riskLevel: 'High',
    note: 'Monkeys directly on pole hardware verified by patrol.',
    reason: '',
    actor: 'Admin',
    actorRole: 'Admin',
    expectedVersion: 0,
  });
  assert.equal(noAiAdded.ok, true);
  if (!noAiAdded.ok) return;
  assert.equal(noAiAdded.adjustment.previousLevel, null);
  assert.equal(noAiAdded.history.length, 1);
  assert.equal(noAiAdded.history[0].previousLevel, null);
  assert.equal(noAiAdded.history[0].kind, 'user_adjusted');

  // Preview adapter still isolates preview records with isPreview: true
  const storage = createTestStorage();
  const previewA = new PreviewRiskAssessmentAdapter({ storage, delayMs: 0 });
  const saved = await previewA.adjustRisk({
    eventId: 'EVT-0440',
    aiRisk: vm.aiRisk,
    capturedAt: vm.captured,
    riskLevel: 'Medium',
    note: 'Sample preview observation note.',
    reason: 'Sample preview reason for level adjustment.',
    actor: 'Session reviewer',
    actorRole: 'Admin',
    expectedVersion: 0,
  });
  assert.equal(saved.ok, true);
  if (!saved.ok) return;
  assert.equal(saved.adjustment.version, 1);
  assert.equal(saved.history[0].kind, 'user_adjusted');
  assert.equal(saved.history[0].previousNote, vm.aiRisk.summary);

  // Reload in fresh instance sharing storage
  const previewB = new PreviewRiskAssessmentAdapter({ storage, delayMs: 0 });
  const reloaded = await previewB.getState('EVT-0440', vm.aiRisk, vm.captured);
  assert.equal(reloaded.adjustment?.riskLevel, 'Medium');
  assert.equal(reloaded.history.length, 2);

  // Stale version conflict
  const conflict = await previewB.adjustRisk({
    eventId: 'EVT-0440',
    aiRisk: vm.aiRisk,
    capturedAt: vm.captured,
    riskLevel: 'High',
    note: 'Another edit',
    reason: 'Stale expectedVersion triggers conflict.',
    actor: 'Another reviewer',
    expectedVersion: 0,
  });
  assert.equal(conflict.ok, false);
  if (!conflict.ok) assert.equal(conflict.code, 'CONFLICT');

  // Restore preserves full history
  const restored = await previewB.restoreAiRisk({
    eventId: 'EVT-0440',
    aiRisk: vm.aiRisk,
    capturedAt: vm.captured,
    actor: 'Session reviewer',
    restoreNote: 'Returning to AI baseline.',
  });
  assert.equal(restored.ok, true);
  if (!restored.ok) return;
  assert.equal(restored.adjustment, null);
  assert.equal(restored.history[0].kind, 'restored_ai');
  assert.equal(restored.history[0].reason, 'Returning to AI baseline.');
  assert.equal(restored.history.length, 3);
});

test('Style Contract Guard: Event Detail & shared Sheet scrim contain zero forbidden blur, ExternalLink, or slash-opacity hex tokens', () => {
  const detailFiles = [
    'src/pages/EventDetail.tsx',
    'src/components/ui/sheet.tsx',
    'src/components/common/InlineNote.tsx',
    'src/components/events/detail/EventDetailHeader.tsx',
    'src/components/events/detail/RiskAssessmentCard.tsx',
    'src/components/events/detail/RiskProbabilityBar.tsx',
    'src/components/events/detail/RiskAdjustmentForm.tsx',
    'src/components/events/detail/RiskConfirmDialog.tsx',
    'src/components/events/detail/RiskUnsavedDialog.tsx',
    'src/components/events/detail/RiskRestoreDialog.tsx',
    'src/components/events/detail/RiskHistorySheet.tsx',
    'src/components/events/detail/DetectionSpecificationCard.tsx',
    'src/components/events/detail/VendorDataCard.tsx',
    'src/components/events/detail/LocationCard.tsx',
    'src/components/events/detail/KeyFactsCard.tsx',
    'src/components/events/detail/AlertHistoryCard.tsx',
    'src/preview/eventRisk/EventRiskPreviewLabSheet.tsx',
  ];

  const forbiddenPatterns = [
    { name: 'backdrop-blur', regex: /backdrop-blur/ },
    { name: 'ExternalLink icon', regex: /\bExternalLink\b/ },
    { name: 'shadow-md/lg/xl', regex: /\bshadow-(?:md|lg|xl)\b/ },
    {
      name: 'slash opacity on hex surface token',
      regex: /\b(?:bg-card|bg-popover|bg-muted|bg-background|border-border)\/\d+/,
    },
  ];

  const violations: string[] = [];
  for (const rel of detailFiles) {
    const abs = path.resolve(process.cwd(), rel);
    const content = fs.readFileSync(abs, 'utf8');
    for (const pat of forbiddenPatterns) {
      if (pat.regex.test(content)) {
        violations.push(`${rel}: matched forbidden ${pat.name}`);
      }
    }
  }

  assert.deepEqual(violations, [], `Style contract violations found:\n${violations.join('\n')}`);
});
