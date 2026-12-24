import type { FalconEvent } from './events.ts';
import { formatAbsoluteMYT, getCapturedInstant, getServerNow } from '../lib/dateTime.ts';

export interface EventFilterState {
  /** Event ids matching the tag filter (any of match). Undefined when no tag filter is set. */
  tagEventIds?: string[];
  /** Only events of this site (site register id). */
  siteId?: string;
  tab?: 'all' | 'new' | 'acknowledged' | 'in_case' | 'resolved';
  search?: string;
  priority?: string[] | string; // array or comma-separated string for multi-select
  status?: string[] | string;   // array or comma-separated string for multi-select
  caseFilter?: 'all' | 'with_case' | 'without_case' | string;
  timeRange?: 'today' | '24h' | '7d' | '30d' | 'custom' | string;
  customTimeStart?: string;
  customTimeEnd?: string;
  source?: string[] | string;
  device?: string;
  asset?: string;
  poleScopeEventIds?: string[];
  capturedBefore?: string; // for Alert history scoped view
  fromEventId?: string;
  /** Effective risk level (SCRUM 438, TFV 342). none lists events with no level. */
  risk?: InboxRisk;
  /** Acknowledgement: pending (New), acknowledged (Acknowledged or In case), dismissed (Resolved). */
  ack?: InboxAck;
  /** Reference time for the time filter. Defaults to getServerNow(). */
  now?: Date;
  /** Event origin: camera or manual (TFV 358 FR 13). */
  origin?: InboxOrigin;
}

export type InboxOrigin = 'camera' | 'manual' | 'field';
export const ORIGIN_OPTIONS: ReadonlyArray<{ value: InboxOrigin; label: string }> = [
  { value: 'camera', label: 'Camera' },
  { value: 'manual', label: 'Manual' },
  { value: 'field', label: 'Field report' },
];

/** Where an event came from, in the words of an operator. A camera event names its camera, never a place it cannot know. */
export function eventSourceText(event: Pick<FalconEvent, 'origin' | 'source' | 'device'>): string {
  if (event.origin === 'manual') return event.source === 'Field report' ? 'Field report' : 'Reported by a person';
  return event.device ? `Camera ${event.device}` : 'Camera';
}

/** Events per source. Field reports are manual events, so people holds both. */
export function sourceCounts(events: readonly FalconEvent[]): { all: number; camera: number; manual: number } {
  const manual = events.filter((event) => event.origin === 'manual').length;
  return { all: events.length, camera: events.length - manual, manual };
}

/** The cameras behind a list of events, by id. */
export const camerasOf = (events: readonly FalconEvent[]): string[] =>
  [...new Set(events.flatMap((event) => (event.origin !== 'manual' && event.device ? [event.device] : [])))].sort();

export type InboxRisk = 'high' | 'medium' | 'low' | 'none';
export type InboxAck = 'pending' | 'acknowledged' | 'dismissed';
export type InboxCase = 'with' | 'none';
export type InboxTime = '24h' | '7d' | '30d';

export const RISK_OPTIONS: ReadonlyArray<{ value: InboxRisk; label: string }> = [
  { value: 'high', label: 'High' },
  { value: 'medium', label: 'Medium' },
  { value: 'low', label: 'Low' },
  { value: 'none', label: 'Not rated' },
];
export const CASE_OPTIONS: ReadonlyArray<{ value: InboxCase; label: string }> = [
  { value: 'with', label: 'With case' },
  { value: 'none', label: 'No case' },
];
export const ACK_OPTIONS: ReadonlyArray<{ value: InboxAck; label: string }> = [
  { value: 'pending', label: 'Not acknowledged' },
  { value: 'acknowledged', label: 'Acknowledged' },
  { value: 'dismissed', label: 'Dismissed' },
];
export const TIME_OPTIONS: ReadonlyArray<{ value: InboxTime; label: string }> = [
  { value: '24h', label: 'Last 24 hours' },
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
];

const pick = <T extends string>(options: ReadonlyArray<{ value: T }>, raw: string | null | undefined): T | undefined =>
  options.find((option) => option.value === raw)?.value;

/** Inbox URL state (E1). Unknown values and a stale ?priority= are ignored. */
export function parseInboxUrlState(params: URLSearchParams) {
  const rawCase = params.get('case');
  return {
    risk: pick(RISK_OPTIONS, params.get('risk')),
    case: pick(CASE_OPTIONS, rawCase === 'with_case' ? 'with' : rawCase === 'without_case' ? 'none' : rawCase),
    ack: pick(ACK_OPTIONS, params.get('ack')),
    time: pick(TIME_OPTIONS, params.get('time') === 'today' ? '24h' : params.get('time')),
    q: params.get('q') ?? '',
    origin: pick(ORIGIN_OPTIONS, params.get('source')),
  };
}

/** Minutes since capture, or null when the captured value cannot be read. */
export function capturedMinutesAgo(e: Pick<FalconEvent, 'captured'>, now: Date = getServerNow()): number | null {
  const instant = getCapturedInstant(e.captured, now);
  return instant ? (now.getTime() - instant.date.getTime()) / 60_000 : null;
}

/** Acknowledgement state of an event. */
export function ackStateOf(e: Pick<FalconEvent, 'state'>): InboxAck {
  return e.state === 'New' ? 'pending' : e.state === 'Resolved' ? 'dismissed' : 'acknowledged';
}

/** The effective level in lower case (risk filter and KPI), or none. */
export function effectiveRiskKey(e: FalconEvent): InboxRisk {
  const level = effectivePriority(e);
  return level === 'High' || level === 'Critical' ? 'high' : level === 'Medium' ? 'medium' : level === 'Low' ? 'low' : 'none';
}

/** Inbox KPI cards (E1). Global counts, not changed by filters. */
export function getInboxCounts(events: FalconEvent[], now: Date = getServerNow()) {
  return {
    total: events.length,
    highRisk: events.filter((e) => effectiveRiskKey(e) === 'high').length,
    withCase: events.filter((e) => Boolean(e.caseId)).length,
    last24h: events.filter((e) => {
      const minutes = capturedMinutesAgo(e, now);
      return minutes !== null && minutes <= 1440;
    }).length,
  };
}

/**
 * Checks whether an event occurred on "Today" (MYT operational day).
 * In mock dataset, index < 122 or timestamp within recent 24h of operational now.
 */
export function isEventToday(event: FalconEvent, now: Date = getServerNow()): boolean {
  const minutes = capturedMinutesAgo(event, now);
  return minutes !== null && minutes <= 1440;
}

/**
 * Priority severity rank (lower number = higher severity):
 * Critical (1) > High (2) > Medium (3) > Low (4)
 */
export const PRIORITY_RANK: Record<string, number> = {
  Critical: 1,
  High: 2,
  Medium: 3,
  Low: 4,
};

/**
 * Status sequence rank:
 * New (1) > Acknowledged (2) > In case / Case created (3) > Resolved (4)
 */
export const STATUS_RANK: Record<string, number> = {
  New: 1,
  Acknowledged: 2,
  'In case': 3,
  Resolved: 4,
};

/** The AI risk level of an event, or null when the AI did not rate it. */
export function aiLevelOf(e: Pick<FalconEvent, 'priority' | 'aiRated' | 'riskLevel'>): FalconEvent['priority'] | null {
  if (e.riskLevel !== undefined) return e.riskLevel === 'high' ? 'High' : e.riskLevel === 'medium' ? 'Medium' : e.riskLevel === 'low' ? 'Low' : null;
  return e.aiRated === false ? null : e.priority;
}

/**
 * The level that counts (TFV 342 FR 10): the level set at acknowledge when it exists,
 * otherwise the AI level. The risk filter, the High tile, tab counts and sorting use it.
 */
export function effectivePriority(e: Pick<FalconEvent, 'priority' | 'aiRated' | 'riskLevel' | 'riskAck'>): FalconEvent['priority'] | null {
  return e.riskAck?.level ?? aiLevelOf(e);
}

/**
 * Core filter evaluator.
 * Allows ignoring specific filters (e.g. ignoreStatus for faceted tab counts).
 */
export function matchEvent(
  e: FalconEvent,
  filters: EventFilterState,
  options?: { ignoreStatus?: boolean }
): boolean {
  // 1. Scoped context filters (Asset, Device, Pole scope, Captured Before)
  if (filters.asset && e.asset !== filters.asset) return false;
  if (filters.device && e.device !== filters.device) return false;
  if (filters.poleScopeEventIds && !filters.poleScopeEventIds.includes(e.id)) return false;
  if (filters.tagEventIds && !filters.tagEventIds.includes(e.id)) return false;
  if (filters.siteId && e.siteId !== filters.siteId) return false;
  if (filters.capturedBefore) {
    if (filters.capturedBefore.startsWith('EVT-')) {
      const targetNum = parseInt(filters.capturedBefore.replace(/\D/g, ''), 10);
      const currNum = parseInt(e.id.replace(/\D/g, ''), 10);
      if (!isNaN(targetNum) && !isNaN(currNum) && currNum >= targetNum) return false;
    } else {
      const targetTime = new Date(filters.capturedBefore).getTime();
      const currTime = new Date(e.captured).getTime();
      if (!isNaN(targetTime) && !isNaN(currTime) && currTime >= targetTime) return false;
    }
  }

  // 2. Status / Tab filter (only if not ignored for faceted status counts)
  if (!options?.ignoreStatus) {
    if (filters.tab && filters.tab !== 'all') {
      if (filters.tab === 'new' && e.state !== 'New') return false;
      if (filters.tab === 'acknowledged' && e.state !== 'Acknowledged') return false;
      if (filters.tab === 'in_case' && e.state !== 'In case') return false;
      if (filters.tab === 'resolved' && e.state !== 'Resolved') return false;
    }

    if (filters.status && filters.status.length > 0) {
      const raw: string[] = Array.isArray(filters.status) ? filters.status : (filters.status as string).split(',');
      const normStatuses = raw.map((s: string) => (s.trim() === 'Case Created' ? 'In case' : s.trim()));
      if (!normStatuses.includes(e.state)) return false;
    }
  }

  // 3. Priority filter (multi-select)
  if (filters.priority && filters.priority.length > 0) {
    const raw: string[] = Array.isArray(filters.priority) ? filters.priority : (filters.priority as string).split(',');
    const norm = raw.map((p: string) => p.trim());
    const level = effectivePriority(e);
    if (!level || !norm.includes(level)) return false;
  }

  if (filters.risk && effectiveRiskKey(e) !== filters.risk) return false;
  if (filters.ack && ackStateOf(e) !== filters.ack) return false;
  if (filters.origin === 'field' ? e.source !== 'Field report' : filters.origin && (e.origin ?? 'camera') !== filters.origin) return false;

  // 4. Case filter
  if (filters.caseFilter && filters.caseFilter !== 'all') {
    if ((filters.caseFilter === 'with_case' || filters.caseFilter === 'with') && !e.caseId) return false;
    if ((filters.caseFilter === 'without_case' || filters.caseFilter === 'none') && e.caseId) return false;
    if (filters.caseFilter.startsWith('CAS-') && e.caseId !== filters.caseFilter) return false;
  }

  // 5. Time Range filter, from the captured instant
  if (filters.timeRange) {
    const tr = filters.timeRange.toLowerCase();
    const limit = tr === 'today' || tr === '24h' || tr === 'last 24 hours' ? 1440 : tr === '7d' || tr === 'last 7 days' ? 7 * 1440 : tr === '30d' || tr === 'last 30 days' ? 30 * 1440 : null;
    if (limit !== null) {
      const minutes = capturedMinutesAgo(e, filters.now ?? getServerNow());
      if (minutes === null || minutes > limit) return false;
    }
  }

  // 6. Source filter
  if (filters.source && filters.source.length > 0) {
    const raw: string[] = Array.isArray(filters.source) ? filters.source : (filters.source as string).split(',');
    const norm = raw.map((s: string) => s.trim());
    if (!norm.includes(e.source)) return false;
  }

  // 7. Search query
  if (filters.search && filters.search.trim()) {
    const q = filters.search.toLowerCase().trim();
    const matchId = e.id.toLowerCase().includes(q);
    const matchType = e.type.toLowerCase().includes(q);
    const matchDevice = e.device?.toLowerCase().includes(q) || false;
    if (!matchId && !matchType && !matchDevice) {
      return false;
    }
  }

  return true;
}

/**
 * Filter events using canonical rules
 */
export function filterEvents(events: FalconEvent[], filters: EventFilterState): FalconEvent[] {
  return events.filter((e) => matchEvent(e, filters));
}

/**
 * Faceted Status Tab Counts.
 * Calculates tab counts respecting all active filters EXCEPT the status filter itself.
 * All = New + Acknowledged + Case Created + Resolved
 */
export function getStatusCounts(
  events: FalconEvent[],
  filters: EventFilterState
): {
  all: number;
  new: number;
  acknowledged: number;
  in_case: number;
  resolved: number;
} {
  // Base list filtered by everything except status
  const base = events.filter((e) => matchEvent(e, filters, { ignoreStatus: true }));

  const counts = {
    all: base.length,
    new: base.filter((e) => e.state === 'New').length,
    acknowledged: base.filter((e) => e.state === 'Acknowledged').length,
    in_case: base.filter((e) => e.state === 'In case').length,
    resolved: base.filter((e) => e.state === 'Resolved').length,
  };

  return counts;
}

/**
 * KPI Strip Counts (4 cells matching INBOX_FINAL).
 * Scoped to active context if context filter is applied.
 */
export function getKpiCounts(
  events: FalconEvent[],
  scopedFilters?: EventFilterState
): {
  newUnack: number;
  highAndCritical: number;
  withoutCase: number;
  todayEvents: number;
} {
  // If scoped by context (e.g. Alert history for CBL-005), evaluate on scoped list
  const base = scopedFilters ? filterEvents(events, scopedFilters) : events;

  return {
    newUnack: base.filter((e) => e.state === 'New').length,
    highAndCritical: base.filter((e) => {
      const level = effectivePriority(e);
      return level === 'High' || level === 'Critical';
    }).length,
    withoutCase: base.filter((e) => !e.caseId).length,
    todayEvents: base.filter((e) => isEventToday(e)).length,
  };
}

/**
 * Sorts events according to column and direction.
 * Priority sorts by severity rank: Critical (1) > High (2) > Medium (3) > Low (4).
 */
export function sortEvents(
  events: FalconEvent[],
  key: string,
  direction: 'asc' | 'desc',
  /** Number of tags of an event, for sorting by the Tags column. */
  tagCount: (id: string) => number = () => 0
): FalconEvent[] {
  return [...events].sort((a, b) => {
    let result = 0;

    if (key === 'tags') {
      const difference = tagCount(a.id) - tagCount(b.id);
      // Equal counts keep the newest first in both directions.
      if (!difference) return parseInt(b.id.replace(/\D/g, ''), 10) - parseInt(a.id.replace(/\D/g, ''), 10);
      result = difference;
    } else if (key === 'priority') {
      const rankA = PRIORITY_RANK[effectivePriority(a) ?? ''] || 99;
      const rankB = PRIORITY_RANK[effectivePriority(b) ?? ''] || 99;
      result = rankA - rankB;
    } else if (key === 'status') {
      const rankA = STATUS_RANK[a.state] || 99;
      const rankB = STATUS_RANK[b.state] || 99;
      result = rankA - rankB;
    } else if (key === 'captured') {
      const now = getServerNow();
      const timeA = getCapturedInstant(a.captured, now)?.date.getTime() ?? 0;
      const timeB = getCapturedInstant(b.captured, now)?.date.getTime() ?? 0;
      result = timeA - timeB || parseInt(a.id.replace(/\D/g, ''), 10) - parseInt(b.id.replace(/\D/g, ''), 10);
    } else {
      const valA = ((a as any)[key] || '').toString().toLowerCase();
      const valB = ((b as any)[key] || '').toString().toLowerCase();
      result = valA.localeCompare(valB);
    }

    return direction === 'asc' ? result : -result;
  });
}

/**
 * Generates standard CSV export adhering to section 3.1:
 * CSV columns: event ID, captured (ISO and MYT), type, source, device, asset, priority, status, case.
 * File name: "events_YYYY-MM-DD_HHMM.csv"
 */
export function exportEventsToCsv(eventsToExport: FalconEvent[]): void {
  const headers = [
    'Event ID',
    'Captured (ISO)',
    'Captured (MYT)',
    'Type',
    'Source',
    'Device',
    'Asset',
    'Risk',
    'Status',
    'Case ID',
  ];

  const rows = eventsToExport.map((e) => {
    const iso = getCapturedInstant(e.captured)?.date.toISOString() ?? e.captured;
    const myt = formatAbsoluteMYT(e.captured);
    return [
      e.id,
      `"${iso}"`,
      `"${myt}"`,
      `"${e.type}"`,
      `"${e.source}"`,
      e.device || 'N/A',
      e.asset,
      effectivePriority(e) ?? 'Not rated',
      e.state === 'In case' ? 'Case Created' : e.state,
      e.caseId || 'None',
    ].join(',');
  });

  const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows].join('\n');
  const encodedUri = encodeURI(csvContent);
  const now = new Date();
  const dateStr = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}_${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;

  const link = document.createElement('a');
  link.setAttribute('href', encodedUri);
  link.setAttribute('download', `events_${dateStr}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
