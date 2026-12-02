/**
 * Event detail checks D1 to D18 (SCRUM 438 AC 1 to AC 11, TFV 342 AC 1 to AC 10). Pure: each check
 * builds its own demo seed and an isolated acknowledge store. Run from Prototype tools ("Run event
 * detail checks") and from src/test/event_detail_ai_risk.test.ts. D19 runs in the terminal.
 */
import { aiSectionModel, ATTRIBUTE_LIMITS, formatProbabilities } from './eventAiRules.ts';
import { eventsWithSeedAcks, type EventCheck } from './eventChecks.ts';
import { DEMO_SEQS, codeOf } from './eventSeed.ts';
import { effectiveRiskKey, filterEvents, getInboxCounts, parseInboxUrlState } from './eventSelectors.ts';
import type { FalconEvent } from './events.ts';
import { createMemoryTextStorage } from '../lib/jsonStorage.ts';
import { EVENT_RISK_MESSAGES, EVENT_RISK_STORAGE_KEY } from '../features/eventRisk/config.ts';
import { createEventRiskStore } from '../features/eventRisk/localAdapter.ts';
import { canAcknowledge, historyLine, levelText, startLevel, validateAcknowledge } from '../features/eventRisk/rules.ts';

const CHECK_NOW = new Date('2026-12-02T09:35:00+08:00');
const OPERATOR = { name: 'Operator (sample)', role: 'Operator' as const };

function check(id: string, label: string, run: () => string | true): EventCheck {
  try {
    const result = run();
    return { id, label, pass: result === true, detail: result === true ? 'Pass' : result };
  } catch (error) {
    return { id, label, pass: false, detail: error instanceof Error ? error.message : String(error) };
  }
}

export function runEventDetailChecks(now: Date = CHECK_NOW): EventCheck[] {
  const demo = eventsWithSeedAcks('demo', now);
  const bySeq = (seq: number) => demo.find((e) => e.id === codeOf(seq))!;
  const store = () => createEventRiskStore(createMemoryTextStorage(EVENT_RISK_STORAGE_KEY), () => now);
  const merge = (list: FalconEvent[], id: string, ack: NonNullable<FalconEvent['riskAck']>) =>
    list.map((e) => (e.id === id ? { ...e, state: 'Acknowledged' as const, riskAck: ack } : e));

  return [
    check('D1', 'AC 1: done plus High stores high and keeps the ai keys; the page shows High', () => {
      const e = bySeq(DEMO_SEQS.high);
      const keys = Object.keys(e.attributes ?? {}).filter((k) => k.startsWith('ai.'));
      return e.riskLevel === 'high' && keys.length >= 8 && aiSectionModel(e.ai)?.badge === 'High' ? true : `${e.riskLevel} ${keys.length}`;
    }),
    check('D2', 'AC 2: summary failed shows High, no summary, no Summary model and the note summary timeout', () => {
      const m = aiSectionModel(bySeq(DEMO_SEQS.summaryFailed).ai)!;
      return m.badge === 'High' && !m.summary && !m.rows.some((r) => r.label === 'Summary model') && m.note === 'summary timeout' ? true : JSON.stringify(m);
    }),
    check('D3', 'AC 3: failed shows AI rating failed with the error, and the inbox Risk cell is empty', () => {
      const e = bySeq(DEMO_SEQS.failed);
      const m = aiSectionModel(e.ai)!;
      return m.status === 'failed' && m.badge === null && m.rows.length === 0 && Boolean(m.note) && effectiveRiskKey(e) === 'none' ? true : JSON.stringify(m);
    }),
    check('D4', 'AC 4: an event without ai keys has no AI risk section', () => {
      const e = demo.find((x) => !x.ai && !x.riskAck)!;
      return aiSectionModel(e.ai) === null ? true : e.id;
    }),
    check('D5', 'AC 5: Critical is stored, shows Not rated and still shows its summary', () => {
      const e = bySeq(DEMO_SEQS.badLevel);
      const m = aiSectionModel(e.ai)!;
      return e.attributes?.['ai.riskLevel'] === 'Critical' && e.riskLevel === null && m.badge === 'Not rated' && Boolean(m.summary) ? true : JSON.stringify(m);
    }),
    check('D6', 'AC 6: every type is free text of 100 characters or less', () => {
      const long = demo.filter((e) => !e.type || e.type.length > ATTRIBUTE_LIMITS.maxTypeLength);
      return long.length ? `${long.length} too long` : true;
    }),
    check('D7', 'AC 7: the case event has an AI record, so the event page and the case page show the section', () => {
      const e = bySeq(DEMO_SEQS.highWithCase);
      return Boolean(e.caseId) && aiSectionModel(e.ai)?.badge === 'High' ? true : `${e.caseId}`;
    }),
    check('D8', 'AC 8: Risk filter High, Medium, Low and Not rated; ?risk=none lists events with no level', () => {
      const none = filterEvents(demo, { risk: parseInboxUrlState(new URLSearchParams('risk=none')).risk, now });
      const ok = none.length > 0 && none.every((e) => effectiveRiskKey(e) === 'none');
      const sum = (['high', 'medium', 'low', 'none'] as const).reduce((n, r) => n + filterEvents(demo, { risk: r, now }).length, 0);
      return ok && sum === demo.length ? true : `${none.length} / ${sum}`;
    }),
    check('D9', 'AC 9: High events carry the summary for the tooltip and the High risk card counts them', () => {
      const high = filterEvents(demo, { risk: 'high', now });
      const withSummary = high.filter((e) => e.ai?.summary).length;
      return getInboxCounts(demo, now).highRisk === high.length && withSummary === high.length - 1 ? true : `${high.length} / ${withSummary}`;
    }),
    check('D10', 'AC 10: the vendor priority is stored as sent and a ?priority= in the URL is ignored', () => {
      const e = bySeq(554);
      const state = parseInboxUrlState(new URLSearchParams('priority=high'));
      return e.vendor?.priority === '1' && !('priority' in state) && state.risk === undefined ? true : 'Vendor priority or URL wrong';
    }),
    check('D11', 'Probabilities and confidence show whole percents, criteria shows only in Vendor data', () => {
      const m = aiSectionModel(bySeq(554).ai)!;
      const text = formatProbabilities({ High: 0.01, Medium: 0.03, Low: 0.96 });
      const confidence = m.rows.find((r) => r.label === 'Confidence')?.value ?? '';
      const criteriaInVendor = bySeq(554).attributes?.['ai.criteria'] === '3';
      return text === 'High 1% · Medium 3% · Low 96%' && /^\d+%$/.test(confidence) && !m.rows.some((r) => /criteria/i.test(r.label)) && criteriaInVendor ? true : `${text} ${confidence}`;
    }),
    check('D12', 'TFV 342 AC 1 and 2: the dialog starts at High and keeping High needs no reason', () => {
      return startLevel('High') === 'High' && validateAcknowledge('High', 'High', '') === undefined ? true : 'Start level or reason rule wrong';
    }),
    check('D13', 'TFV 342 AC 3: Low with an empty reason is blocked', () => {
      const message = validateAcknowledge('High', 'Low', '  ');
      return message === 'Write a reason for the new risk level.' ? true : `${message}`;
    }),
    check('D14', 'TFV 342 AC 4 and 5: Low with a reason shows Low (AI: High) and the history line', () => {
      const ack = store().acknowledge({ eventId: codeOf(DEMO_SEQS.high), aiLevel: 'High', level: 'Low', reason: 'Branch only.' }, OPERATOR);
      const line = historyLine(ack);
      return levelText('High', ack) === 'Low (AI: High)' && line === `AI: High, changed to Low by ${OPERATOR.name}. Reason: Branch only.` ? true : line;
    }),
    check('D15', 'TFV 342 AC 6 and 7: after D14 the Low filter lists it and the High filter and card do not', () => {
      const id = codeOf(DEMO_SEQS.high);
      const after = merge(demo, id, { level: 'Low', aiLevel: 'High', reason: 'Branch only.', by: OPERATOR.name, at: now.toISOString() });
      const low = filterEvents(after, { risk: 'low', now }).some((e) => e.id === id);
      const high = filterEvents(after, { risk: 'high', now }).some((e) => e.id === id);
      return low && !high && getInboxCounts(after, now).highRisk === getInboxCounts(demo, now).highRisk - 1 ? true : `${low} ${high}`;
    }),
    check('D16', 'TFV 342 AC 8: no AI level acknowledged as Medium shows Medium (AI: not rated)', () => {
      const e = bySeq(DEMO_SEQS.ackedNoAi);
      return levelText(null, e.riskAck) === 'Medium (AI: not rated)' ? true : levelText(null, e.riskAck);
    }),
    check('D17', 'TFV 342 AC 9: an acknowledged event cannot change its level', () => {
      const s = store();
      try {
        s.acknowledge({ eventId: codeOf(DEMO_SEQS.ackedLow), aiLevel: 'High', level: 'High', reason: '' }, OPERATOR);
      } catch (error) {
        return (error as Error).message === EVENT_RISK_MESSAGES.alreadyAcknowledged && s.get(codeOf(DEMO_SEQS.ackedLow))?.level === 'Low' ? true : (error as Error).message;
      }
      return 'A second acknowledge was accepted';
    }),
    check('D18', 'TFV 342 AC 10: a role without events.acknowledge has no acknowledge control', () => {
      return !canAcknowledge('Viewer') && !canAcknowledge('Field') && canAcknowledge('Operator') ? true : 'Role rule wrong';
    }),
  ];
}
