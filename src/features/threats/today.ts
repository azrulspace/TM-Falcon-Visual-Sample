/**
 * What is waiting on Animal and rodent, most urgent first (Needs action page). Every count comes from the
 * rule of the page it opens, so the two always agree. Pure: no React, no storage. Reached by tests.
 */
import type { FalconEvent } from '../../data/events.ts';
import { effectiveRiskKey } from '../../data/eventSelectors.ts';
import { getCapturedInstant } from '../../lib/dateTime.ts';
import type { UserRole } from '../../lib/permissions.ts';
import type { ImpactRow } from '../deterrent/impact.ts';
import { latestInspection } from '../deterrent/rules.ts';
import type { RollerInspection, RollerRow } from '../deterrent/types.ts';
import { EFFECTIVENESS_PATH, impactPath, INVENTORY_PATH, requestPath, REQUESTS_PATH, SCHEDULE_PATH } from '../preventive/paths.ts';
import { dueState, scheduledRequests, todayMyt } from '../preventive/rules.ts';
import type { InstallationRequest } from '../preventive/types.ts';
import { rollerPath } from '../assets/paths.ts';
import { canThreat, threatPath } from './rules.ts';

export interface TodayRow {
  key: 'high' | 'cameras' | 'late' | 'approve' | 'inspections' | 'checks' | 'broken' | 'repair';
  /** critical: something is wrong or late now; warning: waits for a decision or a check; info: already being handled. */
  tone: 'critical' | 'warning' | 'info';
  /** The count and what it counts, for example "2 installations late". */
  title: string;
  /** How long the oldest record waits, for example "Oldest 9 days". Left out when no date is known. */
  summary?: string;
  /** How many records wait. */
  total: number;
  /** The page where it is handled, and what its link says. */
  to: string;
  action: string;
}

export interface TodayInput {
  role: UserRole;
  /** Calendar day in MYT, year month day. */
  today: string;
  events: readonly FalconEvent[];
  cameras: ReadonlyArray<{ identifier: string; connectivityState: string; lastContactAt?: string | null }>;
  requests: InstallationRequest[];
  rollers: readonly RollerRow[];
  inspections: RollerInspection[];
  impact: ReadonlyArray<Pick<ImpactRow, 'roller' | 'next'>>;
}

export const EVENTS_PATH = threatPath('animal', 'analysis', 'events');
export const REPORTS_PATH = `${EVENTS_PATH}?source=manual`;

/** How many lines the other cards of the page show, and how far ahead Coming up looks. */
export const TODAY_CFG = { cardRows: 3, comingUpRows: 5, comingUpDays: 14 } as const;

const count = (n: number, one: string, many: string) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
const dayOf = (instant: string | null | undefined) => (instant ? todayMyt(new Date(instant)) : null);
/** "Oldest 9 days", the one rule for every line. Nothing when no record has a date. */
const oldest = (days: ReadonlyArray<string | null>, today: string) => {
  const day = days.filter((item) => item !== null).sort()[0];
  if (!day) return undefined;
  return day >= today ? 'Oldest today' : `Oldest ${count(dueState(day, today).days, 'day', 'days')}`;
};
const URGENCY: ReadonlyArray<TodayRow['tone']> = ['critical', 'warning', 'info'];

/** The waiting work a role may see, the most urgent kind first. A kind of work with nothing waiting has no row. */
export function todayRows({ role, today, events, cameras, requests, rollers, inspections, impact }: TodayInput): TodayRow[] {
  const rows: TodayRow[] = [];
  /** `since` has one day per waiting record: since when it waits, or null when that is not known. */
  const add = (key: TodayRow['key'], tone: TodayRow['tone'], since: ReadonlyArray<string | null>, [one, many]: [string, string], to: string, action: string) => {
    if (since.length) rows.push({ key, tone, total: since.length, title: count(since.length, one, many), summary: oldest(since, today), to, action });
  };

  if (canThreat(role, 'animal', 'events.view')) {
    const high = events.filter((event) => event.state === 'New' && effectiveRiskKey(event) === 'high');
    const captured = high.map((event) => getCapturedInstant(event.captured)?.date);
    add('high', 'critical', captured.map((date) => (date ? todayMyt(date) : null)), ['high risk event', 'high risk events'], `${EVENTS_PATH}?risk=high&ack=pending`, 'View events');
    const down = cameras.filter((camera) => camera.connectivityState !== 'online');
    add('cameras', 'critical', down.map((camera) => dayOf(camera.lastContactAt)), ['camera not online', 'cameras not online'], threatPath('animal', 'analysis', 'live'), 'View live camera');
  }

  if (canThreat(role, 'animal', 'preventive.view')) {
    const overdue = scheduledRequests(requests).filter((item) => item.plannedFor && dueState(item.plannedFor, today).state === 'overdue');
    add('late', 'critical', overdue.map((item) => item.plannedFor ?? null), ['installation late', 'installations late'], SCHEDULE_PATH, 'View schedule');
    const asked = requests.filter((item) => item.stage === 'Requested');
    add('approve', 'warning', asked.map((item) => dayOf(item.requestedAt)), ['request to approve', 'requests to approve'], REQUESTS_PATH, 'View requests');
  }

  if (canThreat(role, 'animal', 'deterrent.view')) {
    const toPlan = inspections.filter((item) => item.status === 'Requested');
    add('inspections', 'warning', toPlan.map((item) => dayOf(item.requestedAt)), ['inspection to schedule', 'inspections to schedule'], INVENTORY_PATH, 'View rollers');
    const checks = impact.flatMap((row) => (row.next?.overdue ? [row.next.date] : []));
    add('checks', 'warning', checks, ['effectiveness check overdue', 'effectiveness checks overdue'], EFFECTIVENESS_PATH, 'View effectiveness');

    // Since the inspection that found the condition.
    const latest = rollers.map((roller) => latestInspection(inspections, roller.key));
    for (const [key, condition, tone] of [['broken', 'Broken', 'critical'], ['repair', 'Under repair', 'info']] as const) {
      const found = latest.filter((item) => item?.condition === condition);
      const what = condition.toLowerCase();
      add(key, tone, found.map((item) => dayOf(item?.inspectedAt)), [`roller ${what}`, `rollers ${what}`], `${INVENTORY_PATH}?condition=${encodeURIComponent(condition)}`, 'View rollers');
    }
  }
  return rows.sort((a, b) => URGENCY.indexOf(a.tone) - URGENCY.indexOf(b.tone));
}

/** How many records wait in all, for the tab. */
export const waitingCount = (rows: readonly TodayRow[]) => rows.reduce((sum, row) => sum + row.total, 0);

/** Every event not acknowledged, the same count as the list it opens. Zero when all of them are high risk, which already have a row. */
export function allPending(events: readonly FalconEvent[]): number {
  const pending = events.filter((event) => event.state === 'New');
  return pending.some((event) => effectiveRiskKey(event) !== 'high') ? pending.length : 0;
}

/** What people reported, newest first: the same events as the list behind REPORTS_PATH. */
export const animalReports = (events: readonly FalconEvent[]): FalconEvent[] =>
  events.filter((event) => event.origin === 'manual').sort((a, b) => Date.parse(b.captured) - Date.parse(a.captured));

export interface ComingUpItem {
  key: string;
  title: string;
  /** Calendar day, year month day. */
  date: string;
  days: number;
  detail?: string;
  to: string;
  /** The page with every item of this kind. */
  list: { to: string; label: string };
}

/** Planned work of the next days, the soonest first. What is past its date is waiting work, so it is never in both. */
export function comingUp({ role, today, requests, rollers, inspections, impact }: Pick<TodayInput, 'role' | 'today' | 'requests' | 'rollers' | 'inspections' | 'impact'>): ComingUpItem[] {
  const items: ComingUpItem[] = [];
  const add = (item: Omit<ComingUpItem, 'days'>) => {
    const due = dueState(item.date, today);
    if (due.state !== 'overdue' && due.days <= TODAY_CFG.comingUpDays) items.push({ ...item, days: due.days });
  };
  if (canThreat(role, 'animal', 'preventive.view')) {
    for (const request of scheduledRequests(requests)) {
      if (request.plannedFor) add({ key: request.id, title: `Install rollers ${request.id}`, date: request.plannedFor, detail: request.assignedTeam, to: requestPath(request.id), list: { to: SCHEDULE_PATH, label: 'View schedule' } });
    }
  }
  if (canThreat(role, 'animal', 'deterrent.view')) {
    for (const item of inspections) {
      const roller = rollers.find((row) => row.key === item.rollerKey);
      if (item.status === 'Confirmed' && item.plannedFor && roller) add({ key: item.id, title: `Inspect roller ${roller.code}`, date: item.plannedFor, detail: item.assignedTeam, to: rollerPath(roller.key), list: { to: INVENTORY_PATH, label: 'View rollers' } });
    }
    for (const { roller, next } of impact) {
      if (next) add({ key: `check-${roller.key}`, title: `Effectiveness check, ${roller.code}`, date: next.date, detail: `day ${next.day} after installation`, to: impactPath(roller.code), list: { to: EFFECTIVENESS_PATH, label: 'View effectiveness' } });
    }
  }
  return items.sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
}
