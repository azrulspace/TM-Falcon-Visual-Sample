import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { RISK_SEVERITY_TOKENS, formatConfidencePct, formatDetectorCountsToChips, formatProbabilities } from '../lib/riskAssessment.ts';
import { formatEventSourceLabel } from '../lib/eventSourceLabels.ts';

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

test('Style Contract Guard: Event Detail & shared Sheet scrim contain zero forbidden blur, ExternalLink, or slash-opacity hex tokens', () => {
  const detailFiles = [
    'src/pages/EventDetail.tsx',
    'src/components/ui/sheet.tsx',
    'src/components/common/InlineNote.tsx',
    'src/components/events/detail/EventDetailHeader.tsx',
    'src/components/events/detail/RiskAssessmentCard.tsx',
    'src/components/events/detail/RiskProbabilityBar.tsx',
    'src/components/events/detail/RiskHistorySheet.tsx',
    'src/components/events/detail/DetectionSpecificationCard.tsx',
    'src/components/events/detail/VendorDataCard.tsx',
    'src/components/events/detail/LocationCard.tsx',
    'src/components/events/detail/KeyFactsCard.tsx',
    'src/components/events/detail/AlertHistoryCard.tsx',
    'src/features/eventRisk/AcknowledgeDialog.tsx',
    'src/features/eventRisk/EventRiskLevel.tsx',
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
