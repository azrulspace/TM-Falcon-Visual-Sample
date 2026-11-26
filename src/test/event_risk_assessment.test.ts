import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  RISK_ADJUSTMENT_CONFIG,
  computeRiskAdjustmentDiff,
  formatConfidencePct,
  formatDetectorCountsToChips,
  formatProbabilities,
  validateRiskAdjustment,
} from '../lib/riskAssessment.ts';
import {
  getEventRiskPermissions,
  getRoleFromAccountLabel,
} from '../lib/permissions.ts';
import {
  PreviewRiskAssessmentAdapter,
  RealRiskAssessmentAdapter,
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

test('Risk Assessment Helpers: formatConfidencePct & formatProbabilities (Low, Medium, High order)', () => {
  assert.equal(formatConfidencePct(0.91), '91%');
  assert.equal(formatConfidencePct(91), '91%');
  assert.equal(formatConfidencePct(null), null);

  const probs = formatProbabilities({ High: 0.01, Medium: 0.05, Low: 0.94 });
  assert.ok(probs);
  assert.equal(probs.summaryText, 'Low 94% · Medium 5% · High 1%');
  assert.deepEqual(
    probs.segments.map((s) => s.level),
    ['Low', 'Medium', 'High']
  );
  assert.equal(probs.segments[0].isHighest, true);
  assert.equal(probs.segments[1].isHighest, false);
  assert.equal(probs.segments[2].isHighest, false);
  assert.match(probs.ariaLabel, /Probability by risk level: Low 94 percent, Medium 5 percent, High 1 percent/);
});

test('Risk Assessment Helpers: formatDetectorCountsToChips', () => {
  const chips = formatDetectorCountsToChips({ person: 3, vehicle: 1 });
  assert.deepEqual(chips, [
    { label: 'person', count: 3, displayText: 'person · 3' },
    { label: 'vehicle', count: 1, displayText: 'vehicle · 1' },
  ]);
  assert.deepEqual(formatDetectorCountsToChips(null), []);
});

test('Risk Adjustment Validation: dirty check, required reason on level change, optional reason on note-only change', () => {
  const baselineNote = 'Low risk. People were seen moving on the ground.';

  // 1. Unchanged -> not dirty
  const untouched = validateRiskAdjustment({
    selectedLevel: 'Low',
    baselineLevel: 'Low',
    note: baselineNote,
    baselineNote,
    reason: '',
  });
  assert.equal(untouched.isDirty, false);
  assert.equal(untouched.isValid, true);

  // 2. Level changed with empty reason -> invalid
  const missingReason = validateRiskAdjustment({
    selectedLevel: 'Medium',
    baselineLevel: 'Low',
    note: baselineNote,
    baselineNote,
    reason: '',
  });
  assert.equal(missingReason.isDirty, true);
  assert.equal(missingReason.levelChanged, true);
  assert.equal(missingReason.isValid, false);
  assert.ok(missingReason.errors.reason);

  // 3. Level changed with too-short reason -> invalid
  const shortReason = validateRiskAdjustment({
    selectedLevel: 'High',
    baselineLevel: 'Low',
    note: baselineNote,
    baselineNote,
    reason: 'Too short',
  });
  assert.equal(shortReason.isValid, false);
  assert.match(shortReason.errors.reason || '', new RegExp(String(RISK_ADJUSTMENT_CONFIG.minReasonLength)));

  // 4. Level changed with valid reason -> valid
  const validLevelChange = validateRiskAdjustment({
    selectedLevel: 'Medium',
    baselineLevel: 'Low',
    note: 'Worker stepped closer to pole guy wire while loading vehicle.',
    baselineNote,
    reason: 'Field supervisor verified proximity to anchor wire.',
  });
  assert.equal(validLevelChange.isDirty, true);
  assert.equal(validLevelChange.isValid, true);
  assert.deepEqual(validLevelChange.errors, {});

  // 5. Note-only edit with empty reason -> valid & dirty
  const noteOnly = validateRiskAdjustment({
    selectedLevel: 'Low',
    baselineLevel: 'Low',
    note: 'Three pedestrians walked across the carpark without approaching the pole.',
    baselineNote,
    reason: '',
  });
  assert.equal(noteOnly.isDirty, true);
  assert.equal(noteOnly.levelChanged, false);
  assert.equal(noteOnly.isValid, true);

  // 6. Empty note -> invalid
  const emptyNote = validateRiskAdjustment({
    selectedLevel: 'Low',
    baselineLevel: 'Low',
    note: '   ',
    baselineNote,
    reason: '',
  });
  assert.equal(emptyNote.isValid, false);
  assert.ok(emptyNote.errors.note);
});

test('Risk Adjustment Diff: computes level and note transitions cleanly', () => {
  const diff = computeRiskAdjustmentDiff({
    fromLevel: 'Low',
    toLevel: 'Medium',
    fromNote: 'Old summary',
    toNote: 'Updated field observation',
    reason: 'Confirmed by patrol team on site.',
  });
  assert.equal(diff.levelChanged, true);
  assert.equal(diff.noteChanged, true);
  assert.equal(diff.fromLevel, 'Low');
  assert.equal(diff.toLevel, 'Medium');
});

test('Event Risk Permissions: Admin/Operator vs Viewer & connected vs disconnected endpoint', () => {
  assert.equal(getRoleFromAccountLabel('Viewer (read-only)'), 'Viewer');
  assert.equal(getRoleFromAccountLabel('Admin (sample)'), 'Admin');

  const adminDisconnected = getEventRiskPermissions('Admin', { hasAdjustEndpoint: false });
  assert.equal(adminDisconnected.canAdjustRisk, true);
  assert.equal(adminDisconnected.isAdjustConnected, false);
  assert.equal(adminDisconnected.adjustDisabledReason, 'Adjusting is not available yet.');

  const adminConnected = getEventRiskPermissions('Admin', { hasAdjustEndpoint: true });
  assert.equal(adminConnected.canAdjustRisk, true);
  assert.equal(adminConnected.isAdjustConnected, true);
  assert.equal(adminConnected.canRestoreAiRisk, true);

  const viewer = getEventRiskPermissions('Viewer', { hasAdjustEndpoint: true });
  assert.equal(viewer.canAdjustRisk, false);
  assert.equal(viewer.canRestoreAiRisk, false);
  assert.equal(viewer.canViewRiskHistory, true);
});

test('RiskAssessmentAdapter: Real adapter is non-destructive and Preview adapter persists adjust, conflict, and restore without overwriting AI', async () => {
  const vm = adaptEventDetailDtoToViewModel(EVT_0440_FIXTURE);
  assert.ok(vm.aiRisk);

  // 1. Real adapter reports capability false and never mutates
  const realAdapter = new RealRiskAssessmentAdapter();
  assert.equal(realAdapter.capabilities.canAdjust, false);
  const realAttempt = await realAdapter.adjustRisk();
  assert.equal(realAttempt.ok, false);
  assert.equal(realAttempt.code, 'NOT_IMPLEMENTED');

  // 2. Preview adapter persists across reloads, detects stale version conflicts, and preserves AI baseline on restore
  const storage = createTestStorage();
  const previewA = new PreviewRiskAssessmentAdapter({ storage, delayMs: 0 });
  const initialState = await previewA.getState('EVT-0440', vm.aiRisk, vm.captured);
  assert.equal(initialState.adjustment, null);
  assert.equal(initialState.history.length, 1);
  assert.equal(initialState.history[0].kind, 'ai_generated');

  // Save adjustment
  const saved = await previewA.adjustRisk({
    eventId: 'EVT-0440',
    aiRisk: vm.aiRisk,
    capturedAt: vm.captured,
    riskLevel: 'Medium',
    note: 'Contractor unloaded ladder near pole base.',
    reason: 'Observed ladder positioned within 2m of distribution pole.',
    actor: 'Ahmad Syukri',
    actorRole: 'Admin',
    expectedVersion: 0,
  });
  assert.equal(saved.ok, true);
  if (!saved.ok) return;
  assert.equal(saved.adjustment.riskLevel, 'Medium');
  assert.equal(saved.adjustment.version, 1);
  assert.equal(saved.history.length, 2);
  assert.equal(saved.history[0].kind, 'user_adjusted');
  assert.equal(saved.history[1].kind, 'ai_generated');

  // Reload in fresh adapter instance sharing storage
  const previewB = new PreviewRiskAssessmentAdapter({ storage, delayMs: 0 });
  const reloaded = await previewB.getState('EVT-0440', vm.aiRisk, vm.captured);
  assert.equal(reloaded.adjustment?.riskLevel, 'Medium');
  assert.equal(reloaded.adjustment?.adjustedBy, 'Ahmad Syukri');
  assert.equal(reloaded.history.length, 2);

  // Stale version conflict detection
  const conflictRes = await previewB.adjustRisk({
    eventId: 'EVT-0440',
    aiRisk: vm.aiRisk,
    capturedAt: vm.captured,
    riskLevel: 'High',
    note: 'Another edit',
    reason: 'Stale expectedVersion should trigger conflict.',
    actor: 'Nurul Huda',
    expectedVersion: 0,
  });
  assert.equal(conflictRes.ok, false);
  if (!conflictRes.ok) {
    assert.equal(conflictRes.code, 'CONFLICT');
    assert.equal(conflictRes.conflict?.actor, 'Ahmad Syukri');
  }

  // Simulated error preserves stored state
  const errRes = await previewB.adjustRisk({
    eventId: 'EVT-0440',
    aiRisk: vm.aiRisk,
    capturedAt: vm.captured,
    riskLevel: 'High',
    note: 'Retry test',
    reason: 'Simulated network failure check.',
    actor: 'Ahmad Syukri',
    expectedVersion: 1,
    simMode: 'error',
  });
  assert.equal(errRes.ok, false);
  if (!errRes.ok) assert.equal(errRes.code, 'ERROR');

  // Restore AI assessment clears active override while appending audit entry and preserving history
  const restored = await previewB.restoreAiRisk({
    eventId: 'EVT-0440',
    aiRisk: vm.aiRisk,
    capturedAt: vm.captured,
    actor: 'Ahmad Syukri',
  });
  assert.equal(restored.ok, true);
  if (!restored.ok) return;
  assert.equal(restored.adjustment, null);
  assert.equal(restored.history.length, 3);
  assert.equal(restored.history[0].kind, 'restored_ai');
  assert.equal(restored.history[1].kind, 'user_adjusted');
  assert.equal(restored.history[2].kind, 'ai_generated');
});

test('Style Contract Guard: Event Detail components contain zero forbidden blur, ExternalLink, or slash-opacity hex tokens', () => {
  const detailFiles = [
    'src/pages/EventDetail.tsx',
    'src/components/events/detail/EventDetailHeader.tsx',
    'src/components/events/detail/RiskAssessmentCard.tsx',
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
  ];

  const forbiddenPatterns = [
    { name: 'backdrop-blur', regex: /backdrop-blur/ },
    { name: 'ExternalLink icon', regex: /\bExternalLink\b/ },
    { name: 'shadow-md/lg/2xl', regex: /\bshadow-(?:md|lg|xl|2xl)\b/ },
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
