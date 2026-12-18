/**
 * Event inbox checks E1 to E11 (staging alignment, SCRUM 438, TFV 342). Pure: every check builds its
 * own copy of the seed at a fixed load time, so the checks never touch the browser data.
 * Run from Prototype tools ("Run event checks") and from src/test/events_invariants.test.ts.
 * E12 (typecheck, lint, build) runs in the terminal.
 */
import { navigationConfig } from '../config/navigation.ts';
import { aiRecordOf, riskLevelOf } from './eventAiRules.ts';
import { buildEvents, events as loadedEvents, type FalconEvent } from './events.ts';
import { DEMO_SEQS, codeOf } from './eventSeed.ts';
import {
  RISK_OPTIONS,
  effectiveRiskKey,
  filterEvents,
  getInboxCounts,
  parseInboxUrlState,
  sortEvents,
  type EventFilterState,
} from './eventSelectors.ts';
import { formatRelativeTime } from '../lib/dateTime.ts';
import { levelText } from '../features/eventRisk/rules.ts';
import { SAMPLE_EVENTS, buildSeed as buildTagSeed } from '../features/tags/seed.ts';

export interface EventCheck {
  id: string;
  label: string;
  pass: boolean;
  detail: string;
}

const CHECK_NOW = new Date('2026-12-02T09:35:00+08:00');

const withAck = (event: FalconEvent, level: 'High' | 'Medium' | 'Low', reason: string): FalconEvent => ({
  ...event,
  state: event.state === 'New' ? 'Acknowledged' : event.state,
  riskAck: { level, aiLevel: event.riskLevel === 'high' ? 'High' : event.riskLevel === 'medium' ? 'Medium' : event.riskLevel === 'low' ? 'Low' : null, reason, by: 'Check', at: CHECK_NOW.toISOString() },
});

/** Merges the seed acknowledgements the way EventsContext does. */
export function eventsWithSeedAcks(profile: 'demo' | 'staging', now: Date = CHECK_NOW): FalconEvent[] {
  const built = buildEvents(profile, now);
  const acks = new Map(built.acknowledgements.map((ack) => [ack.eventId, ack]));
  return built.events.map((event) => {
    const ack = acks.get(event.id);
    if (!ack) return event;
    const { eventId: _eventId, ...riskAck } = ack;
    return { ...event, riskAck };
  });
}

function check(id: string, label: string, run: () => string | true): EventCheck {
  try {
    const result = run();
    return { id, label, pass: result === true, detail: result === true ? 'Pass' : result };
  } catch (error) {
    return { id, label, pass: false, detail: error instanceof Error ? error.message : String(error) };
  }
}

const params = (text: string) => new URLSearchParams(text);

export function runEventChecks(now: Date = CHECK_NOW): EventCheck[] {
  const staging = eventsWithSeedAcks('staging', now);
  const demo = eventsWithSeedAcks('demo', now);
  const f = (list: FalconEvent[], filters: EventFilterState) => filterEvents(list, { ...filters, now });

  return [
    check('E1', 'Sidebar: events live under the threats, with no standalone Event inbox item (TFV 357)', () => {
      const items = navigationConfig.flatMap((section) => section.items);
      if (items.some((item) => item.route.startsWith('/events'))) return 'A standalone events item is still in the sidebar';
      return items.filter((item) => item.threatId).length === 3 ? true : 'Threat items missing';
    }),
    check('E2', 'Staging profile: Total 309, High risk 0, With case 10, Last 24 hours 31', () => {
      const c = getInboxCounts(staging, now);
      return c.total === 309 && c.highRisk === 0 && c.withCase === 10 && c.last24h === 31 ? true : JSON.stringify(c);
    }),
    check('E3', 'First six rows are EVT 0554 to EVT 0549 with 23m, 16h four times, then 17h', () => {
      const rows = sortEvents(staging, 'captured', 'desc').slice(0, 6);
      const ids = rows.map((e) => e.id).join(',');
      const labels = rows.map((e) => formatRelativeTime(e.captured, now)).join(',');
      const wantIds = [554, 553, 552, 551, 550, 549].map(codeOf).join(',');
      const wantLabels = '23m ago,16h ago,16h ago,16h ago,16h ago,17h ago';
      return ids === wantIds && labels === wantLabels ? true : `${ids} / ${labels}`;
    }),
    check('E4', 'Risk filter High, Medium, Low and Not rated give the right counts and the URL restores each', () => {
      for (const option of RISK_OPTIONS) {
        const expected = demo.filter((e) => effectiveRiskKey(e) === option.value).length;
        const got = f(demo, { risk: parseInboxUrlState(params(`risk=${option.value}`)).risk }).length;
        if (got !== expected) return `${option.value}: ${got} instead of ${expected}`;
      }
      const sum = RISK_OPTIONS.reduce((n, option) => n + f(demo, { risk: option.value }).length, 0);
      return sum === demo.length ? true : `Options sum to ${sum}`;
    }),
    check('E5', 'Case, Acknowledgement, Time and search work alone and combined', () => {
      const withCase = f(staging, { caseFilter: 'with' }).length;
      const noCase = f(staging, { caseFilter: 'none' }).length;
      const ack = f(staging, { ack: 'acknowledged' }).length;
      const dismissed = f(staging, { ack: 'dismissed' }).length;
      const pending = f(staging, { ack: 'pending' }).length;
      const day = f(staging, { timeRange: '24h' }).length;
      const week = f(staging, { timeRange: '7d' }).length;
      const search = f(staging, { search: 'evt-0554' }).length;
      const combined = f(staging, { caseFilter: 'with', ack: 'acknowledged', timeRange: '24h' });
      const expectedCombined = staging.filter((e) => e.caseId && e.state !== 'New' && e.state !== 'Resolved' && f([e], { timeRange: '24h' }).length);
      if (withCase !== 10 || noCase !== 299) return `case ${withCase}/${noCase}`;
      if (ack !== 34 || dismissed !== 21 || pending !== 254) return `ack ${ack}/${dismissed}/${pending}`;
      if (day !== 31 || week <= day) return `time ${day}/${week}`;
      if (search !== 1 || f(staging, { search: 'dev-001' }).length < 200) return `search ${search}`;
      return combined.length === expectedCombined.length ? true : `combined ${combined.length}`;
    }),
    check('E6', 'riskLevelOf returns null for Critical, high, empty, failed and no ai keys, and high for done plus High', () => {
      const cases: Array<[Record<string, string>, string | null]> = [
        [{ 'ai.status': 'done', 'ai.riskLevel': 'Critical' }, null],
        [{ 'ai.status': 'done', 'ai.riskLevel': 'high' }, null],
        [{ 'ai.status': 'done', 'ai.riskLevel': '' }, null],
        [{ 'ai.status': 'failed', 'ai.riskLevel': 'High' }, null],
        [{ 'detector.status': 'done' }, null],
        [{ 'ai.status': 'done', 'ai.riskLevel': 'High' }, 'high'],
      ];
      const bad = cases.find(([attributes, want]) => riskLevelOf(attributes) !== want);
      return bad ? `Wrong for ${JSON.stringify(bad[0])}` : true;
    }),
    check('E7', 'aiRecordOf keeps the event with a bad probabilities JSON or a confidence of 1.2 and nulls only that field', () => {
      const record = aiRecordOf({ 'ai.status': 'done', 'ai.riskLevel': 'Low', 'ai.probabilities': '{bad', 'ai.confidence': '1.2', 'ai.summary': 'Low risk. Fine.' });
      if (!record) return 'No record';
      return record.probabilities === null && record.confidence === null && record.level === 'low' && record.summary === 'Low risk. Fine.' ? true : JSON.stringify(record);
    }),
    check('E8', 'Demo High risk card shows 3 and lists exactly those; acknowledging one as Low drops it by one', () => {
      const high = f(demo, { risk: 'high' }).map((e) => e.id).sort().join(',');
      const want = [DEMO_SEQS.summaryFailed, DEMO_SEQS.high, DEMO_SEQS.highWithCase].map(codeOf).join(',');
      if (getInboxCounts(demo, now).highRisk !== 3 || high !== want) return high;
      const target = codeOf(DEMO_SEQS.high);
      const after = demo.map((e) => (e.id === target ? withAck(e, 'Low', 'Check') : e));
      const moved = f(after, { risk: 'low' }).some((e) => e.id === target);
      return getInboxCounts(after, now).highRisk === 2 && moved ? true : 'Count or Low filter did not change';
    }),
    check('E9', 'No Priority filter or card: a stale ?priority= is ignored', () => {
      const state = parseInboxUrlState(params('priority=high'));
      const keys = Object.keys(getInboxCounts(staging, now)).join(',');
      return !('priority' in state) && keys === 'total,highRisk,withCase,last24h' ? true : keys;
    }),
    check('E10', 'Demo EVT 0542 shows Low (AI: High), EVT 0541 shows Medium and counts under Medium', () => {
      const changed = demo.find((e) => e.id === codeOf(DEMO_SEQS.ackedLow))!;
      const noAi = demo.find((e) => e.id === codeOf(DEMO_SEQS.ackedNoAi))!;
      const a = levelText(changed.riskLevel ? 'High' : null, changed.riskAck);
      const b = levelText(null, noAi.riskAck);
      const inMedium = f(demo, { risk: 'medium' }).some((e) => e.id === noAi.id);
      return a === 'Low (AI: High)' && b === 'Medium (AI: not rated)' && inMedium ? true : `${a} / ${b} / ${inMedium}`;
    }),
    check('E11', 'Tag seed links only existing events and the sample rows are the twelve newest older events', () => {
      const ids = new Set(loadedEvents.map((e) => e.id));
      const rows = sortEvents(buildEvents(undefined, now).events, 'captured', 'desc').slice(0, 12).map((e) => e.id).join(',');
      const missing = buildTagSeed(now).eventLinks.filter((link) => !ids.has(link.eventId));
      if (missing.length) return `${missing.length} links to missing events`;
      return SAMPLE_EVENTS.map((s) => s.id).join(',') === rows ? true : 'Sample rows differ';
    }),
  ];
}
