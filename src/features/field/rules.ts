/**
 * Pure rules of Field Team mode: who may switch role, where a role lands, the AI risk areas, the
 * tasks derived from the records, what a person sent, and the checks of the field forms. No React.
 */
import { accounts } from '../../data/accounts.ts';
import { getRoleFromAccountLabel, type UserRole } from '../../lib/permissions.ts';
import type { StreetFacts } from '../predictive/data.ts';
import type { InstallationRequest } from '../preventive/types.ts';
import { DEFAULT_SITE_ID } from '../sites/config.ts';
import type { CrossingObservation, RollerInspection } from '../deterrent/types.ts';
import { haversineDistanceMeters } from '../../lib/geo.ts';
import { INSTALLED_REASON } from '../deterrent/config.ts';
import { dueState } from '../preventive/rules.ts';
import { FIELD_CFG, FIELD_MESSAGES, FIELD_TEAMS } from './config.ts';
import type { BlockedJob } from './blocked.ts';
import type { AiInsight, FieldUser, InspectionItemInput, QueuedAction, SessionRole, Task, TaskStatus } from './types.ts';

export { FIELD_TEAMS };

const personName = (label: string) => label.replace(/\s*\(sample\)\s*/i, '').trim();

/** The users of the prototype, one per sample account. Only Admin may view the system as another role. */
export const FIELD_USERS: readonly FieldUser[] = accounts.map((account) => {
  const role = getRoleFromAccountLabel(account.label);
  return {
    id: `usr-${role.toLowerCase()}`,
    name: personName(account.label),
    role,
    accountLabel: account.label,
    teamName: role === 'Field' ? FIELD_TEAMS[0] : null,
    siteId: DEFAULT_SITE_ID,
    canSwitchRole: role === 'Admin',
  };
});

/** The user behind an account label. A label outside the samples keeps its own name and role. */
export function userForAccount(label: string | null | undefined): FieldUser | null {
  if (!label) return null;
  const known = FIELD_USERS.find((user) => user.accountLabel === label);
  if (known) return known;
  const role = getRoleFromAccountLabel(label);
  return { id: `usr-${personName(label).toLowerCase().replace(/\W+/g, '-')}`, name: personName(label) || role, role, accountLabel: label, teamName: role === 'Field' ? FIELD_TEAMS[0] : null, siteId: DEFAULT_SITE_ID, canSwitchRole: role === 'Admin' };
}

export const isSessionRole = (value: unknown): value is SessionRole => value === 'Admin' || value === 'Operator' || value === 'Field';

export const canSwitchRole = (user: Pick<FieldUser, 'canSwitchRole'> | null | undefined) => Boolean(user?.canSwitchRole);

/** The role in use: the role viewed as, when the user may switch, else the user's own role. */
export function effectiveRole(user: FieldUser | null, viewAsRole: SessionRole | null): UserRole {
  if (!user) return 'Viewer';
  return viewAsRole && canSwitchRole(user) ? viewAsRole : user.role;
}

/** True while the actual user views the system as a role that is not their own. */
export const isImpersonating = (user: FieldUser | null, viewAsRole: SessionRole | null) => Boolean(user && viewAsRole && canSwitchRole(user) && viewAsRole !== user.role);

/** The sample account label of a role, which every role check of the app reads. */
export function labelForRole(role: UserRole): string {
  return FIELD_USERS.find((user) => user.role === role)?.accountLabel ?? `${role} (sample)`;
}

/** The team a role works in on the field app: the Field user's team while viewing as Field. */
export function teamOf(user: FieldUser | null, role: UserRole, viewAsTeam: string | null = null): string | null {
  if (user?.teamName) return user.teamName;
  if (role === 'Field' && viewAsTeam && canSwitchRole(user) && (FIELD_TEAMS as readonly string[]).includes(viewAsTeam)) return viewAsTeam;
  return role === 'Field' ? (FIELD_USERS.find((item) => item.role === 'Field')?.teamName ?? null) : null;
}

/** Where a role starts after sign in or a switch. */
export const landingPathFor = (role: UserRole) => (role === 'Field' ? FIELD_CFG.landing.Field : FIELD_CFG.landing.Admin);

/** Operator uses the Admin shell without Administration and Settings; Field has the field app only. */
export const canOpenAdministration = (role: UserRole) => role !== 'Operator' && role !== 'Field';

const pct = (value: number) => Math.round(value * 100);

/** Facts an Admin may add to an area, each from a source that is turned on. */
export interface InsightFacts {
  /** Events of the threat in each cabinet area, by area code. Set when event density is on. */
  eventsByArea?: ReadonlyMap<string, number>;
  /** Open installation requests per street name. Set when open requests is on. */
  openRequestsByStreet?: ReadonlyMap<string, number>;
}

/**
 * The AI risk areas: the top streets of the forecast, each with one purpose, to be checked on site.
 * The reason names the cabinets, plus the event density and open requests when an Admin turned those
 * sources on. It never gives a cable length, which is not known. The order stays the forecast's: the
 * weights of the other sources are not agreed.
 */
export function aiInsights(streets: ReadonlyArray<{ street: StreetFacts; year: number }>, count: number = FIELD_CFG.insightCount, facts: InsightFacts = {}): AiInsight[] {
  return streets.slice(0, count).map(({ street, year }) => {
    const cabinets = street.areas.map((code) => code.replace('TPG_', ''));
    const extra: string[] = [];
    if (facts.eventsByArea) {
      const events = street.areas.reduce((sum, code) => sum + (facts.eventsByArea!.get(code) ?? 0), 0);
      extra.push(`${events} Animal and rodent ${events === 1 ? 'event' : 'events'} recorded in these cabinet areas.`);
    }
    if (facts.openRequestsByStreet) {
      const open = facts.openRequestsByStreet.get(street.name) ?? 0;
      extra.push(open ? `${open} roller ${open === 1 ? 'request is' : 'requests are'} still open on this street.` : 'No open roller requests on this street yet.');
    }
    return {
      kind: year >= FIELD_CFG.highRiskChance ? 'high_risk_zone' : 'priority_site',
      street: street.name,
      chanceYearPct: pct(year),
      reason: [`Animals are likely to damage cable here. It passes cabinets ${cabinets.join(', ')}${street.moreAreas ? ' and others' : ''}.`, ...extra].join(' '),
      cabinets,
    };
  });
}

/** Events per cabinet area, from the rows of the Hotspots area table. */
export const eventsByArea = (rows: ReadonlyArray<{ id: string; events: number }>) => new Map(rows.map((row) => [row.id, row.events]));

/** Open installation requests per street, for the requests that name one. */
export function openRequestsByStreet(requests: ReadonlyArray<Pick<InstallationRequest, 'street' | 'stage'>>): Map<string, number> {
  const counts = new Map<string, number>();
  for (const request of requests) {
    if (!request.street || (request.stage !== 'Requested' && request.stage !== 'Approved')) continue;
    counts.set(request.street, (counts.get(request.street) ?? 0) + 1);
  }
  return counts;
}

/** A task is active from its due date; before it, to do; done when its record is complete. */
const statusByDate = (dueDate: string, today: string): TaskStatus => (dueDate <= today ? 'in_progress' : 'todo');

export interface TaskSources {
  requests: Pick<InstallationRequest, 'id' | 'stage' | 'plannedFor' | 'assignedTeam' | 'cableId' | 'record' | 'event' | 'threatId' | 'lat' | 'lng'>[];
  inspections: Pick<RollerInspection, 'id' | 'rollerKey' | 'status' | 'reviewedAt' | 'inspectedAt' | 'plannedFor' | 'assignedTeam'>[];
  /** Field inspections already saved, by task id. */
  fieldInspections: Array<{ taskId: string; at: string }>;
  events: Array<{ id: string; source?: string; state: string; captured?: string; createdAt?: string; type: string }>;
  /** The roller of each inspection, by roller key. */
  rollerCable: Map<string, { cableId: string | null; code: string; lat?: number; lng?: number }>;
  today: string;
}

export const installationTaskId = (requestId: string) => `TSK-INS-${requestId}`;
export const inspectionTaskId = (inspectionId: string) => `TSK-INSP-${inspectionId}`;

/**
 * The tasks of the field teams, derived from the records: installation from approved requests and
 * inspection from scheduled roller inspections. A team gets only the work given to it; work without
 * a team waits with the Operator. Without a team (the Admin panel) every task is listed, plus the
 * Field reports an Operator still has to verify, which the Field role cannot do.
 */
export function deriveTasks(sources: TaskSources, team: string | null = null): Task[] {
  const done = new Set(sources.fieldInspections.map((item) => item.taskId));
  const tasks: Task[] = [];
  for (const request of sources.requests) {
    if (request.threatId !== 'animal' || !request.plannedFor || (request.stage !== 'Approved' && request.stage !== 'Completed')) continue;
    tasks.push({
      id: installationTaskId(request.id),
      type: 'installation',
      title: `Installation ${request.id}`,
      code: request.id,
      place: { lat: request.lat, lng: request.lng },
      spanId: request.cableId ?? null,
      dueDate: request.plannedFor,
      status: request.stage === 'Completed' ? 'done' : statusByDate(request.plannedFor, sources.today),
      assigneeTeam: request.assignedTeam ?? null,
      sourceId: request.id,
    });
  }
  for (const inspection of sources.inspections) {
    const id = inspectionTaskId(inspection.id);
    if (inspection.status !== 'Confirmed' && !(inspection.status === 'Completed' && done.has(id))) continue;
    const roller = sources.rollerCable.get(inspection.rollerKey);
    const due = inspection.plannedFor ?? (inspection.reviewedAt ?? inspection.inspectedAt ?? sources.today).slice(0, 10);
    tasks.push({
      id,
      type: 'inspection',
      title: `Inspection ${roller?.code ?? inspection.rollerKey}`,
      code: roller?.code ?? inspection.id,
      place: roller?.lat !== undefined && roller.lng !== undefined ? { lat: roller.lat, lng: roller.lng } : null,
      spanId: roller?.cableId ?? null,
      dueDate: due,
      status: done.has(id) ? 'done' : statusByDate(due, sources.today),
      assigneeTeam: inspection.assignedTeam ?? null,
      sourceId: inspection.id,
    });
  }
  for (const event of team ? [] : sources.events) {
    if (event.source !== 'Field report') continue;
    const due = (event.createdAt ?? event.captured ?? sources.today).slice(0, 10);
    tasks.push({
      id: `TSK-EVT-${event.id}`,
      type: 'verify_event',
      title: `Verify ${event.id}`,
      code: event.id,
      place: null,
      spanId: null,
      dueDate: due,
      status: event.state === 'New' ? statusByDate(due, sources.today) : 'done',
      assigneeTeam: null,
      sourceId: event.id,
    });
  }
  return tasks
    .filter((task) => !team || task.assigneeTeam === team)
    .sort((a, b) => order(a.status) - order(b.status) || (a.status === 'done' ? b.dueDate.localeCompare(a.dueDate) : a.dueDate.localeCompare(b.dueDate)) || a.id.localeCompare(b.id));
}

const order = (status: TaskStatus) => ({ in_progress: 0, todo: 1, done: 2 })[status];

/** Field activity of a day: tasks running, scheduled ahead, and done. */
export function fieldActivity(tasks: Task[]) {
  return {
    running: tasks.filter((task) => task.status === 'in_progress'),
    scheduled: tasks.filter((task) => task.status === 'todo'),
    done: tasks.filter((task) => task.status === 'done'),
  };
}

/** The tasks of today: everything late or active, plus what is due today. */
export const todayTasks = (tasks: readonly Task[], today: string) => tasks.filter((task) => task.status === 'in_progress' || (task.status === 'todo' && task.dueDate === today));

export interface TaskLists {
  today: Task[];
  upcoming: Task[];
  done: Task[];
}

/**
 * The three lists of the Tasks screen. A task whose record waits in the offline queue is done for the
 * team, so nobody records it twice. A task the team could not do stays open, after the ones it can do.
 */
export function taskLists(tasks: readonly Task[], today: string, waiting: ReadonlySet<string> = new Set(), blocked: ReadonlySet<string> = new Set()): TaskLists {
  const finished = (task: Task) => task.status === 'done' || waiting.has(task.id);
  const open = tasks.filter((task) => !finished(task));
  const now = todayTasks(open, today);
  const possibleFirst = (list: Task[]) => [...list].sort((a, b) => Number(blocked.has(a.id)) - Number(blocked.has(b.id)));
  return { today: possibleFirst(now), upcoming: possibleFirst(open.filter((task) => !now.includes(task))), done: tasks.filter(finished) };
}

/** When a task is due, in words: "Today", "12 days late", "In 3 days". */
export function dueText(task: Pick<Task, 'dueDate' | 'status'>, today: string): { text: string; tone: 'late' | 'today' | 'ahead' | 'done' } {
  if (task.status === 'done') return { text: 'Done', tone: 'done' };
  const { state, days } = dueState(task.dueDate, today);
  const count = `${days} ${days === 1 ? 'day' : 'days'}`;
  if (state === 'today') return { text: 'Today', tone: 'today' };
  return state === 'overdue' ? { text: `${count} late`, tone: 'late' } : { text: days === 1 ? 'Tomorrow' : `In ${count}`, tone: 'ahead' };
}

/** Splits a protected length over rollers in tenths of a metre, so the parts add up exactly. */
export function splitLength(totalM: number, count: number): number[] {
  if (count <= 0) return [];
  const tenths = Math.round(totalM * 10);
  const base = Math.floor(tenths / count);
  return Array.from({ length: count }, (_, index) => (base + (index < tenths - base * count ? 1 : 0)) / 10);
}

type Errors<K extends string> = Partial<Record<K, string>>;
const only = <K extends string>(errors: Record<K, string | undefined>) => Object.fromEntries(Object.entries(errors).filter(([, value]) => value)) as Errors<K>;

export interface FieldEventDraft {
  /** A photo, a video, or both. */
  hasEvidence: boolean;
  lat: number | null;
  lng: number | null;
  threatId: string | null;
  level: string | null;
  note: string;
}

/** Field report checks: evidence, a place (phone, pin or pole), the threat and how serious it is. */
export function validateFieldEvent(draft: FieldEventDraft, allowedThreats: readonly string[]): Errors<'evidence' | 'location' | 'threat' | 'level' | 'note'> {
  return only({
    evidence: draft.hasEvidence ? undefined : FIELD_MESSAGES.evidenceRequired,
    location: draft.lat !== null && draft.lng !== null ? undefined : FIELD_MESSAGES.locationRequired,
    threat: !draft.threatId ? FIELD_MESSAGES.threatRequired : allowedThreats.includes(draft.threatId) ? undefined : FIELD_MESSAGES.threatNotAllowed,
    level: draft.level ? undefined : FIELD_MESSAGES.levelRequired,
    note: draft.note.length > FIELD_CFG.noteMaxLength ? FIELD_MESSAGES.noteTooLong : undefined,
  });
}

/** A roller request starts from an event and says why. The cable is chosen for the person when one is near. */
export function validateFieldRequest(draft: { eventId: string | null; reason: string }): Errors<'event' | 'reason'> {
  const reason = draft.reason.trim();
  return only({
    event: draft.eventId ? undefined : FIELD_MESSAGES.eventRequired,
    reason: !reason ? FIELD_MESSAGES.reasonRequired : reason.length > FIELD_CFG.reasonMaxLength ? FIELD_MESSAGES.reasonTooLong : undefined,
  });
}

/** Every item needs a result; an issue needs its photo, which goes on the event it creates. */
export function validateInspectionItems(items: InspectionItemInput[]): string | undefined {
  if (items.some((item) => !item.result)) return FIELD_MESSAGES.itemsRequired;
  if (items.some((item) => item.result === 'issue' && !item.photo)) return FIELD_MESSAGES.issuePhotoRequired;
  return undefined;
}

export function validateInstallation(draft: { spanId: string | null; rollerCount: number | null; protectedLengthM: number | null; photoBefore: string | null; photoAfter: string | null }): Errors<'span' | 'rollers' | 'length' | 'photos'> {
  const rollers = draft.rollerCount;
  const length = draft.protectedLengthM;
  return only({
    span: draft.spanId ? undefined : FIELD_MESSAGES.spanRequired,
    rollers: rollers === null || !Number.isInteger(rollers) || rollers < 1 || rollers > FIELD_CFG.maxRollers ? FIELD_MESSAGES.rollersRequired : undefined,
    length: length === null || !Number.isFinite(length) || length <= 0 || length > FIELD_CFG.maxLengthM ? FIELD_MESSAGES.lengthRequired : undefined,
    photos: draft.photoBefore && draft.photoAfter ? undefined : FIELD_MESSAGES.photosRequired,
  });
}

export type SentKind = 'event' | 'roller' | 'check' | 'blocked';
export type SentTone = 'waiting' | 'planned' | 'done' | 'returned' | 'closed';

/** One thing a person sent from the field, with where it stands now. */
export interface SentItem {
  id: string;
  kind: SentKind;
  title: string;
  at: string;
  status: string;
  tone: SentTone;
  /** True while someone else has to act. */
  open: boolean;
  target: { type: 'event' | 'request' | 'inspection' | 'span' | 'task'; id: string } | null;
  /** Where it is about, when that is known. */
  place?: { lat: number; lng: number } | null;
}

export interface SentSources {
  events: ReadonlyArray<{ id: string; type: string; state: string; source?: string; createdBy?: string; createdAt?: string; captured: string; siteId?: string; location?: { lat: number; lng: number } | null }>;
  requests: ReadonlyArray<Pick<InstallationRequest, 'id' | 'stage' | 'requestedBy' | 'requestedAt' | 'event' | 'siteId' | 'plannedFor' | 'lat' | 'lng'>>;
  inspections: ReadonlyArray<Pick<RollerInspection, 'id' | 'rollerKey' | 'status' | 'requestedBy' | 'requestedAt' | 'plannedFor' | 'reason'>>;
  observations: ReadonlyArray<Pick<CrossingObservation, 'id' | 'rollerKey' | 'by' | 'at'>>;
  rollers: ReadonlyMap<string, { code: string; cableId: string | null; siteId?: string }>;
  blocked?: readonly BlockedJob[];
}

export const REQUEST_STATUS = {
  Requested: ['Waiting for approval', 'waiting', true],
  Approved: ['Scheduled', 'planned', true],
  Completed: ['Installed', 'done', false],
  Rejected: ['Rejected', 'closed', false],
} as const;
export const INSPECTION_STATUS = {
  Requested: ['Needs a date', 'waiting', true],
  Confirmed: ['Scheduled', 'planned', true],
  Returned: ['Returned to you', 'returned', true],
  Rejected: ['Rejected', 'closed', false],
  Completed: ['Inspected', 'done', false],
} as const;

/** What became of an event a field person reported, in the words of someone who cannot review it. */
export function eventStatus(state: string): { status: string; tone: SentTone; open: boolean } {
  if (state === 'New') return { status: 'Waiting for review', tone: 'waiting', open: true };
  if (state === 'Dismissed') return { status: 'Closed, no action', tone: 'closed', open: false };
  return { status: state === 'Acknowledged' ? 'Reviewed' : state, tone: 'done', open: false };
}

/** "Scheduled 29 Dec" once there is a date. */
const planned = (status: string, tone: SentTone, date?: string) => (tone === 'planned' && date ? `${status} ${dayMonth(date)}` : status);

/** Everything one person sent from this site, newest first. */
export function sentBy(sources: SentSources, input: { me: string; siteId: string }): SentItem[] {
  const items: SentItem[] = [];
  for (const event of sources.events) {
    if (event.source !== 'Field report' || event.createdBy !== input.me || (event.siteId && event.siteId !== input.siteId)) continue;
    items.push({ id: event.id, kind: 'event', title: event.type, at: event.createdAt ?? event.captured, ...eventStatus(event.state), target: { type: 'event', id: event.id }, place: event.location });
  }
  for (const request of sources.requests) {
    if (request.requestedBy !== input.me || request.siteId !== input.siteId) continue;
    const [status, tone, open] = REQUEST_STATUS[request.stage];
    items.push({ id: request.id, kind: 'roller', title: `Roller near ${request.event.id}`, at: request.requestedAt, status: planned(status, tone, request.plannedFor), tone, open, target: { type: 'request', id: request.id }, place: { lat: request.lat, lng: request.lng } });
  }
  for (const inspection of sources.inspections) {
    const roller = sources.rollers.get(inspection.rollerKey);
    // The record written with an installation is not something a person asked for.
    if (inspection.requestedBy !== input.me || (roller?.siteId && roller.siteId !== input.siteId) || inspection.reason === INSTALLED_REASON) continue;
    const [status, tone, open] = INSPECTION_STATUS[inspection.status];
    items.push({ id: inspection.id, kind: 'check', title: `Inspection of ${roller?.code ?? 'a roller'}`, at: inspection.requestedAt, status: planned(status, tone, inspection.plannedFor), tone, open, target: { type: 'inspection', id: inspection.id } });
  }
  for (const observation of sources.observations) {
    const roller = sources.rollers.get(observation.rollerKey);
    if (observation.by !== input.me || (roller?.siteId && roller.siteId !== input.siteId)) continue;
    items.push({ id: observation.id, kind: 'check', title: `Observation of ${roller?.code ?? 'a roller'}`, at: observation.at, status: 'Saved', tone: 'done', open: false, target: roller?.cableId ? { type: 'span', id: roller.cableId } : null });
  }
  for (const job of sources.blocked ?? []) {
    if (job.by !== input.me) continue;
    const answer = !job.closedAt ? 'Waiting for a new date' : job.newDate ? `Scheduled ${dayMonth(job.newDate)}` : 'Closed';
    items.push({ id: job.id, kind: 'blocked', title: `Could not do: ${job.title}`, at: job.at, status: answer, tone: !job.closedAt ? 'waiting' : job.newDate ? 'planned' : 'done', open: !job.closedAt, target: { type: 'task', id: job.taskId }, place: job.place });
  }
  return items.sort((a, b) => Date.parse(b.at) - Date.parse(a.at) || b.id.localeCompare(a.id));
}

/** What one filter of Activity shows. A task that could not be done stands with its own kind of work. */
export function sentOfKind(items: readonly SentItem[], kind: Exclude<SentKind, 'blocked'> | null): SentItem[] {
  if (!kind) return [...items];
  const kindOf = (item: SentItem) => (item.kind !== 'blocked' ? item.kind : item.target?.id.startsWith(inspectionTaskId('')) ? 'check' : 'roller');
  return items.filter((item) => kindOf(item) === kind);
}

/** The figures at the top of the field Home: work due now, work planned later, and what waits for someone else. */
export const homeSummary = (lists: Pick<TaskLists, 'today' | 'upcoming'>, sent: ReadonlyArray<Pick<SentItem, 'tone'>>) => ({
  today: lists.today.length,
  upcoming: lists.upcoming.length,
  waiting: sent.filter((item) => item.tone === 'waiting').length,
});

/** The name of a check and what good looks like: "Cable: no bites" reads as "Cable" and "No bites". */
export function checkParts(label: string): { name: string; good: string | null } {
  const at = label.indexOf(':');
  const good = at > 0 ? label.slice(at + 1).trim() : '';
  return good ? { name: label.slice(0, at).trim(), good: good[0].toUpperCase() + good.slice(1) } : { name: label, good: null };
}

/** Tasks whose record waits in the offline queue. They are finished for the team, so nobody records them twice. */
export function waitingTaskIds(queue: ReadonlyArray<Pick<QueuedAction, 'kind' | 'payload'>>): Set<string> {
  return new Set(
    queue.flatMap(({ kind, payload }) => {
      const { requestId, taskId } = payload as { requestId?: string; taskId?: string };
      if (kind === 'installation' && requestId) return [installationTaskId(requestId)];
      return kind === 'inspection' && taskId ? [taskId] : [];
    }),
  );
}

/** "28 Dec", from a calendar date. */
export const dayMonth = (date: string) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));

/** "Mon 28 Dec", from a calendar date. */
export const shortDay = (date: string) => new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`)).replace(',', '');

/** The calendar date some days later. */
export const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/** Whether a field person may open a request: their own, or work given to their team. */
export const canOpenRequest = (request: Pick<InstallationRequest, 'requestedBy' | 'assignedTeam'>, me: string, team: string | null) => request.requestedBy === me || Boolean(team && request.assignedTeam === team);

export type MapLayer = 'tasks' | 'areas' | 'reports' | 'rollers' | 'devices';

/** One thing on the work map. */
export interface MapItem {
  id: string;
  layer: MapLayer;
  lat: number;
  lng: number;
  title: string;
  detail: string;
  /** The screen it opens, or null when the map card says everything. */
  to: string | null;
}

/** Things closer together than this share one circle, so none hides behind another. */
const SAME_PLACE_M = 12;

/** Groups the items of the map by place. The first item of a group gives its layer, so pass the most important first. */
export function groupPlaces(items: readonly MapItem[]): Array<{ id: string; lat: number; lng: number; items: MapItem[] }> {
  const groups: Array<{ id: string; lat: number; lng: number; items: MapItem[] }> = [];
  for (const item of items) {
    const group = groups.find((entry) => haversineDistanceMeters(entry, item) <= SAME_PLACE_M);
    if (group) group.items.push(item);
    else groups.push({ id: item.id, lat: item.lat, lng: item.lng, items: [item] });
  }
  return groups;
}
