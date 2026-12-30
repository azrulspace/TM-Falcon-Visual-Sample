/**
 * What is waiting on Animal and rodent, most urgent first (Needs action page). The counts, the list and
 * the map are all made from the same records, so they always agree. Pure: no React, no storage. Reached by tests.
 */
import type { FalconEvent } from '../../data/events.ts';
import { effectiveRiskKey } from '../../data/eventSelectors.ts';
import { getCapturedInstant } from '../../lib/dateTime.ts';
import type { UserRole } from '../../lib/permissions.ts';
import { addDays, type ImpactRow } from '../deterrent/impact.ts';
import { latestInspection } from '../deterrent/rules.ts';
import type { RollerInspection, RollerRow } from '../deterrent/types.ts';
import { impactPath, requestPath } from '../preventive/paths.ts';
import { dueState, scheduledRequests, todayMyt } from '../preventive/rules.ts';
import type { InstallationRequest } from '../preventive/types.ts';
import { rollerPath } from '../assets/paths.ts';
import { placeOfCamera } from './cameras.ts';
import { canThreat, threatPath } from './rules.ts';

export type WorkKind = 'high' | 'cameras' | 'late' | 'broken' | 'approve' | 'inspections' | 'checks' | 'repair';
/** critical: something is wrong or late now; warning: waits for a decision or a visit; info: already being handled. */
export type WorkTone = 'critical' | 'warning' | 'info';

/** Every kind of waiting work: how urgent it is, and what a count of it reads as. */
export const WORK_KINDS: Record<WorkKind, { tone: WorkTone; label: string; one: string; many: string }> = {
  high: { tone: 'critical', label: 'High risk events', one: 'high risk event', many: 'high risk events' },
  cameras: { tone: 'critical', label: 'Cameras not online', one: 'camera not online', many: 'cameras not online' },
  late: { tone: 'critical', label: 'Late installations', one: 'installation late', many: 'installations late' },
  broken: { tone: 'critical', label: 'Broken rollers', one: 'roller broken', many: 'rollers broken' },
  approve: { tone: 'warning', label: 'Requests to approve', one: 'request to approve', many: 'requests to approve' },
  inspections: { tone: 'warning', label: 'Inspections without a date', one: 'inspection to schedule', many: 'inspections to schedule' },
  checks: { tone: 'warning', label: 'Overdue observations', one: 'roller observation overdue', many: 'roller observations overdue' },
  repair: { tone: 'info', label: 'Rollers under repair', one: 'roller under repair', many: 'rollers under repair' },
};

/** One record that waits for a person. */
export interface WorkItem {
  key: string;
  kind: WorkKind;
  tone: WorkTone;
  /** What is wrong or asked, in plain words with the record code. */
  title: string;
  detail: string;
  /** Since when it waits, year month day. Null when that is not known. */
  since: string | null;
  /** How long it waits, for example "19 days late". */
  wait?: string;
  lat: number | null;
  lng: number | null;
  /** The record itself. */
  to: string;
  /** What the link does, for example "Open request". */
  action: string;
  image?: string;
}

/** One kind of waiting work with its count, for the tab and the filters. */
export interface TodayRow {
  key: WorkKind;
  tone: WorkTone;
  /** The count and what it counts, for example "2 installations late". */
  title: string;
  label: string;
  /** How long the oldest record waits, for example "Oldest 9 days". Left out when no date is known. */
  summary?: string;
  /** How many records wait. */
  total: number;
}

export interface TodayInput {
  now: Date;
  role: UserRole;
  /** Calendar day in MYT, year month day. */
  today: string;
  events: readonly FalconEvent[];
  cameras: ReadonlyArray<{ identifier: string; connectivityState: string; lastContactAt?: string | null; location?: { lat: number; lng: number } | null }>;
  requests: InstallationRequest[];
  rollers: readonly RollerRow[];
  inspections: RollerInspection[];
  impact: ReadonlyArray<Pick<ImpactRow, 'roller' | 'next'>>;
}

export const EVENTS_PATH = threatPath('animal', 'analysis', 'events');
export const REPORTS_PATH = `${EVENTS_PATH}?source=manual`;

/** How many lines the list shows before Show all, how many the cards show, and how far ahead the planned work looks. */
export const TODAY_CFG = { listRows: 8, cardRows: 3, plannedRows: 6, plannedDays: 14 } as const;

const count = (n: number, one: string, many: string) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
const dayOf = (instant: string | null | undefined) => (instant ? todayMyt(new Date(instant)) : null);
/** "Oldest 9 days", the one rule for every line. Nothing when no record has a date. */
const oldest = (days: ReadonlyArray<string | null>, today: string) => {
  const day = days.filter((item) => item !== null).sort()[0];
  if (!day) return undefined;
  return day >= today ? 'Oldest today' : `Oldest ${count(dueState(day, today).days, 'day', 'days')}`;
};
const URGENCY: readonly WorkTone[] = ['critical', 'warning', 'info'];
const KIND_ORDER = Object.keys(WORK_KINDS) as WorkKind[];

/** Every record that waits and that the role may see: the most urgent kind first, the longest wait first in it. */
export function workItems({ role, now, today, events, cameras, requests, rollers, inspections, impact }: TodayInput): WorkItem[] {
  const items: WorkItem[] = [];
  const add = (kind: WorkKind, item: Omit<WorkItem, 'kind' | 'tone' | 'wait'>, late = false) => {
    const days = item.since && item.since < today ? dueState(item.since, today).days : 0;
    items.push({ ...item, kind, tone: WORK_KINDS[kind].tone, wait: !item.since ? undefined : days ? `${count(days, 'day', 'days')}${late ? ' late' : ''}` : 'Today' });
  };
  const place = (at: { lat: number; lng: number } | null | undefined) => ({ lat: at?.lat ?? null, lng: at?.lng ?? null });

  if (canThreat(role, 'animal', 'events.view')) {
    for (const event of events) {
      if (event.state !== 'New' || effectiveRiskKey(event) !== 'high') continue;
      const captured = getCapturedInstant(event.captured)?.date;
      // Full days since the capture, the same as "8d ago" on the other cards.
      const full = captured ? Math.max(0, Math.floor((now.getTime() - captured.getTime()) / 86_400_000)) : null;
      add('high', { key: event.id, title: `${event.type ?? 'Event'} ${event.id}`, detail: `High risk, not acknowledged. ${event.device ? `Seen by ${event.device}` : 'Reported by a person'}`, since: full === null ? null : addDays(today, -full), ...place(event.location), to: `/events/${event.id}`, action: 'Open event', image: event.snapshots?.[0] });
    }
    for (const camera of cameras) {
      if (camera.connectivityState === 'online') continue;
      add('cameras', { key: camera.identifier, title: `Camera ${camera.identifier} is ${camera.connectivityState}`, detail: 'It may miss animals until it is back online', since: dayOf(camera.lastContactAt), ...place(placeOfCamera(camera)), to: threatPath('animal', 'analysis', 'live'), action: 'Open live camera' });
    }
  }

  if (canThreat(role, 'animal', 'preventive.view')) {
    for (const request of scheduledRequests(requests)) {
      if (request.plannedFor && dueState(request.plannedFor, today).state === 'overdue')
        add('late', { key: request.id, title: `Installation ${request.id} is late`, detail: `${request.reason}. ${request.assignedTeam ?? 'No field team yet'}`, since: request.plannedFor, ...place(request), to: requestPath(request.id), action: 'Open request' }, true);
    }
    for (const request of requests) {
      if (request.stage === 'Requested') add('approve', { key: request.id, title: `Request ${request.id} waits for approval`, detail: `${request.reason}. Asked by ${request.requestedBy}`, since: dayOf(request.requestedAt), ...place(request), to: requestPath(request.id), action: 'Open request' });
    }
  }

  if (canThreat(role, 'animal', 'deterrent.view')) {
    for (const item of inspections) {
      const roller = rollers.find((row) => row.key === item.rollerKey);
      if (item.status === 'Requested') add('inspections', { key: item.id, title: `Inspection ${item.id} needs a date`, detail: `${roller ? `Roller ${roller.code}. ` : ''}${item.reason}`, since: dayOf(item.requestedAt), ...place(roller), to: rollerPath(item.rollerKey), action: 'Open roller' });
    }
    for (const { roller, next } of impact) {
      if (next?.overdue) add('checks', { key: `check-${roller.key}`, title: `Roller ${roller.code} needs an observation`, detail: `Planned ${next.day} days after its installation, to see if it works`, since: next.date, ...place(roller), to: impactPath(roller.code), action: 'Open effectiveness' }, true);
    }
    // Since the inspection that found the condition.
    for (const roller of rollers) {
      const latest = latestInspection(inspections, roller.key);
      const kind = latest?.condition === 'Broken' ? 'broken' : latest?.condition === 'Under repair' ? 'repair' : null;
      if (kind) add(kind, { key: `${kind}-${roller.key}`, title: `Roller ${roller.code} is ${kind === 'broken' ? 'broken' : 'under repair'}`, detail: `Found at inspection ${latest!.id}, on cable ${roller.cableCode}`, since: dayOf(latest!.inspectedAt), ...place(roller), to: rollerPath(roller.key), action: 'Open roller' });
    }
  }
  return items.sort((a, b) => URGENCY.indexOf(a.tone) - URGENCY.indexOf(b.tone) || KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || (a.since ?? '9').localeCompare(b.since ?? '9') || a.key.localeCompare(b.key));
}

/** The same records counted per kind. A kind with nothing waiting has no row. */
export function countWork(items: readonly WorkItem[], today: string): TodayRow[] {
  return KIND_ORDER.flatMap((key) => {
    const own = items.filter((item) => item.kind === key);
    const { tone, label, one, many } = WORK_KINDS[key];
    return own.length ? [{ key, tone, label, total: own.length, title: count(own.length, one, many), summary: oldest(own.map((item) => item.since), today) }] : [];
  });
}

export const todayRows = (input: TodayInput): TodayRow[] => countWork(workItems(input), input.today);

export interface WorkPlace<T> {
  id: string;
  lat: number;
  lng: number;
  items: T[];
}

/** Records that stand at the same spot, about 10 m, share one circle on the map, so none hides another. */
export function workPlaces<T extends { lat: number | null; lng: number | null }>(items: readonly T[]): WorkPlace<T>[] {
  const places = new Map<string, WorkPlace<T>>();
  for (const item of items) {
    if (item.lat === null || item.lng === null) continue;
    const id = `${item.lat.toFixed(4)},${item.lng.toFixed(4)}`;
    if (places.has(id)) places.get(id)!.items.push(item);
    else places.set(id, { id, lat: item.lat, lng: item.lng, items: [item] });
  }
  return [...places.values()];
}

/** How many records wait in all, for the tab. */
export const waitingCount = (rows: readonly Pick<TodayRow, 'total'>[]) => rows.reduce((sum, row) => sum + row.total, 0);

/** Every event not acknowledged, the same count as the list it opens. Zero when all of them are high risk, which already have a row. */
export function allPending(events: readonly FalconEvent[]): number {
  const pending = events.filter((event) => event.state === 'New');
  return pending.some((event) => effectiveRiskKey(event) !== 'high') ? pending.length : 0;
}

/** What people reported, newest first: the same events as the list behind REPORTS_PATH. */
export const animalReports = (events: readonly FalconEvent[]): FalconEvent[] =>
  events.filter((event) => event.origin === 'manual').sort((a, b) => Date.parse(b.captured) - Date.parse(a.captured));

export type PlannedKind = 'Installation' | 'Inspection' | 'Observation';

export interface PlannedItem {
  key: string;
  /** The kind of visit, shown on every line so nobody takes it for an event. */
  kind: PlannedKind;
  title: string;
  /** Calendar day, year month day. */
  date: string;
  days: number;
  detail: string;
  lat: number | null;
  lng: number | null;
  to: string;
}

/** Field visits with a date in the next days, the soonest first. What is past its date is waiting work, so it is never in both. */
export function plannedWork({ role, today, requests, rollers, inspections, impact }: Pick<TodayInput, 'role' | 'today' | 'requests' | 'rollers' | 'inspections' | 'impact'>): PlannedItem[] {
  const items: PlannedItem[] = [];
  const add = (item: Omit<PlannedItem, 'days'>) => {
    const due = dueState(item.date, today);
    if (due.state !== 'overdue' && due.days <= TODAY_CFG.plannedDays) items.push({ ...item, days: due.days });
  };
  if (canThreat(role, 'animal', 'preventive.view')) {
    for (const request of scheduledRequests(requests)) {
      if (request.plannedFor) add({ key: request.id, kind: 'Installation', title: `Install rollers for ${request.id}`, date: request.plannedFor, detail: request.assignedTeam ?? 'No field team yet', lat: request.lat, lng: request.lng, to: requestPath(request.id) });
    }
  }
  if (canThreat(role, 'animal', 'deterrent.view')) {
    for (const item of inspections) {
      const roller = rollers.find((row) => row.key === item.rollerKey);
      if (item.status === 'Confirmed' && item.plannedFor && roller) add({ key: item.id, kind: 'Inspection', title: `Inspect roller ${roller.code}`, date: item.plannedFor, detail: item.assignedTeam ?? 'No field team yet', lat: roller.lat, lng: roller.lng, to: rollerPath(roller.key) });
    }
    for (const { roller, next } of impact) {
      if (next) add({ key: `check-${roller.key}`, kind: 'Observation', title: `Watch roller ${roller.code}`, date: next.date, detail: `${next.day} days after its installation, to see if it works`, lat: roller.lat, lng: roller.lng, to: impactPath(roller.code) });
    }
  }
  return items.sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
}
