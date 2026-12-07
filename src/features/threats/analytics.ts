/**
 * Observed analytics of one threat (TFV 357 Analytics tab). Counts and trends of events that
 * already happened. There are no forecast or predicted values (AC 12), by construction.
 */
import { ackStateOf, capturedMinutesAgo, effectiveRiskKey } from '../../data/eventSelectors.ts';
import type { FalconEvent } from '../../data/events.ts';
import type { FalconCase } from '../../types/cases.ts';
import type { ThreatId } from './types.ts';

export interface ThreatAnalytics {
  total: number;
  last24h: number;
  last7d: number;
  last30d: number;
  highRisk: number;
  notAcknowledged: number;
  openCases: number;
  /** Events per day, oldest first, for the last `days` days. */
  perDay: Array<{ daysAgo: number; count: number }>;
  byRisk: Array<{ key: 'high' | 'medium' | 'low' | 'none'; label: string; count: number }>;
  byActivity: Array<{ label: string; count: number }>;
  byDevice: Array<{ label: string; count: number }>;
}

const RISK_LABELS = { high: 'High', medium: 'Medium', low: 'Low', none: 'Not rated' } as const;

function top(entries: string[], limit: number) {
  const counts = new Map<string, number>();
  entries.forEach((entry) => counts.set(entry, (counts.get(entry) ?? 0) + 1));
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([label, count]) => ({ label, count }));
}

/** Events of one threat, from the record level threat (not from a UI filter). */
export const eventsOfThreat = <T extends Pick<FalconEvent, 'threatId'>>(events: T[], threatId: ThreatId) => events.filter((event) => event.threatId === threatId);

/** Cases of one threat, inherited from their source event. */
export const casesOfThreat = <T extends Pick<FalconCase, 'threatId'>>(cases: T[], threatId: ThreatId) => cases.filter((item) => item.threatId === threatId);

export function threatAnalytics(events: FalconEvent[], cases: Pick<FalconCase, 'status'>[], now: Date, days = 30): ThreatAnalytics {
  const ages = events.map((event) => capturedMinutesAgo(event, now));
  const within = (minutes: number) => ages.filter((age) => age !== null && age <= minutes).length;
  const perDay = Array.from({ length: days }, (_, index) => {
    const daysAgo = days - 1 - index;
    return { daysAgo, count: ages.filter((age) => age !== null && Math.floor(age / 1440) === daysAgo).length };
  });
  const riskKeys = events.map(effectiveRiskKey);
  return {
    total: events.length,
    last24h: within(1440),
    last7d: within(7 * 1440),
    last30d: within(30 * 1440),
    highRisk: riskKeys.filter((key) => key === 'high').length,
    notAcknowledged: events.filter((event) => ackStateOf(event) === 'pending').length,
    openCases: cases.filter((item) => item.status !== 'Closed').length,
    perDay,
    byRisk: (['high', 'medium', 'low', 'none'] as const).map((key) => ({ key, label: RISK_LABELS[key], count: riskKeys.filter((item) => item === key).length })),
    byActivity: top(events.map((event) => event.type), 5),
    byDevice: top(events.map((event) => event.device ?? 'No device'), 5),
  };
}
