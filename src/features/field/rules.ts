/**
 * Pure rules of Field Team mode: who may switch role, where a role lands, the AI assist cards,
 * the tasks derived from the records and the checks of the field forms. No React, testable.
 */
import { accounts } from '../../data/accounts.ts';
import { getRoleFromAccountLabel, type UserRole } from '../../lib/permissions.ts';
import type { StreetFacts } from '../predictive/data.ts';
import type { InstallationRequest } from '../preventive/types.ts';
import { DEFAULT_SITE_ID } from '../sites/config.ts';
import { FIELD_CFG, FIELD_MESSAGES } from './config.ts';
import type { AiInsight, FieldUser, InspectionItemInput, SessionRole, Task, TaskStatus } from './types.ts';

/** Sample field teams of the prototype, the same names the preventive workflow seed uses. */
export const FIELD_TEAMS = ['Field Team Alpha', 'Field Team Beta'] as const;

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

export const isFieldPath = (pathname: string) => pathname === '/field' || pathname.startsWith('/field/');

/** Operator uses the Admin shell without Administration and Settings; Field has the field app only. */
export const canOpenAdministration = (role: UserRole) => role !== 'Operator' && role !== 'Field';

const pct = (value: number) => Math.round(value * 100);

/** Facts the AI assist may add to a card, each from a source an Admin turned on. */
export interface InsightFacts {
  /** Events of the threat in each cabinet area, by area code. Set when event density is on. */
  eventsByArea?: ReadonlyMap<string, number>;
  /** Open installation requests per street name. Set when open requests is on. */
  openRequestsByStreet?: ReadonlyMap<string, number>;
}

/**
 * The AI assist cards from the forecast top streets: a chance at or above the high risk line is a
 * high risk zone (make it an event), below it a priority site (request rollers). The reason is built
 * from the forecast's own figures, plus the event density and open requests when an Admin turned
 * those sources on. The order stays the forecast's: the weights of the other sources are not agreed.
 */
export function aiInsights(streets: ReadonlyArray<{ street: StreetFacts; year: number }>, count: number = FIELD_CFG.insightCount, facts: InsightFacts = {}): AiInsight[] {
  return streets.slice(0, count).map(({ street, year }, index) => {
    const areas = street.areas.map((code) => code.replace('TPG_', '')).join(', ');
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
      reason: [`Ranked ${index + 1} in the Top 10 streets forecast. ${street.cableKm} km of cable passes cabinets ${areas}${street.moreAreas ? ' and others' : ''}.`, ...extra].join(' '),
      spanIds: [],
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

/** Read only summary of one threat on one site for the field app: events waiting, high risk, open requests. */
export function threatSiteSummary(
  events: ReadonlyArray<{ threatId?: string; siteId?: string; state: string; highRisk: boolean }>,
  requests: ReadonlyArray<Pick<InstallationRequest, 'threatId' | 'siteId' | 'stage'>>,
  threatId: string,
  siteId: string,
) {
  const own = events.filter((event) => event.threatId === threatId && (!event.siteId || event.siteId === siteId));
  return {
    pending: own.filter((event) => event.state === 'New').length,
    highRisk: own.filter((event) => event.highRisk).length,
    openRequests: requests.filter((request) => request.threatId === threatId && request.siteId === siteId && (request.stage === 'Requested' || request.stage === 'Approved')).length,
  };
}

/** A task is active from its due date; before it, to do; done when its record is complete. */
const statusByDate = (dueDate: string, today: string): TaskStatus => (dueDate <= today ? 'in_progress' : 'todo');

export interface TaskSources {
  requests: Pick<InstallationRequest, 'id' | 'stage' | 'plannedFor' | 'assignedTeam' | 'cableId' | 'record' | 'event' | 'threatId'>[];
  inspections: Array<{ id: string; rollerKey: string; status: string; reviewedAt?: string; inspectedAt: string | null }>;
  /** Field inspections already saved, by task id. */
  fieldInspections: Array<{ taskId: string; at: string }>;
  events: Array<{ id: string; source?: string; state: string; captured?: string; createdAt?: string; type: string }>;
  /** Cable span of each roller, by roller key. */
  rollerCable: Map<string, { cableId: string | null; code: string }>;
  today: string;
}

/**
 * The tasks of the field teams, derived from the records: installation from approved requests,
 * inspection from confirmed roller inspections, verify event from Field reports not acknowledged.
 * A team sees its own tasks and the ones no team was given yet.
 */
export function deriveTasks(sources: TaskSources, team: string | null = null): Task[] {
  const done = new Set(sources.fieldInspections.map((item) => item.taskId));
  const tasks: Task[] = [];
  for (const request of sources.requests) {
    if (request.threatId !== 'animal' || !request.plannedFor || (request.stage !== 'Approved' && request.stage !== 'Completed')) continue;
    tasks.push({
      id: `TSK-INS-${request.id}`,
      type: 'installation',
      title: `Installation ${request.id}`,
      spanId: request.cableId ?? null,
      poleId: null,
      dueDate: request.plannedFor,
      status: request.stage === 'Completed' ? 'done' : statusByDate(request.plannedFor, sources.today),
      assigneeTeam: request.assignedTeam ?? null,
      sourceId: request.id,
    });
  }
  for (const inspection of sources.inspections) {
    if (inspection.status !== 'Confirmed' && !(inspection.status === 'Completed' && done.has(`TSK-INSP-${inspection.id}`))) continue;
    const id = `TSK-INSP-${inspection.id}`;
    const roller = sources.rollerCable.get(inspection.rollerKey);
    const due = (inspection.reviewedAt ?? inspection.inspectedAt ?? sources.today).slice(0, 10);
    tasks.push({
      id,
      type: 'inspection',
      title: `Inspection ${roller?.code ?? inspection.rollerKey}`,
      spanId: roller?.cableId ?? null,
      poleId: null,
      dueDate: due,
      status: done.has(id) ? 'done' : statusByDate(due, sources.today),
      assigneeTeam: null,
      sourceId: inspection.id,
    });
  }
  for (const event of sources.events) {
    if (event.source !== 'Field report') continue;
    const due = (event.createdAt ?? event.captured ?? sources.today).slice(0, 10);
    tasks.push({
      id: `TSK-EVT-${event.id}`,
      type: 'verify_event',
      title: `Verify ${event.id}`,
      spanId: null,
      poleId: null,
      dueDate: due,
      status: event.state === 'New' ? statusByDate(due, sources.today) : 'done',
      assigneeTeam: null,
      sourceId: event.id,
    });
  }
  return tasks
    .filter((task) => !team || !task.assigneeTeam || task.assigneeTeam === team)
    .sort((a, b) => order(a.status) - order(b.status) || a.dueDate.localeCompare(b.dueDate) || a.id.localeCompare(b.id));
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

/** The tasks of today: everything active, plus what is due today. */
export const todayTasks = (tasks: Task[], today: string) => tasks.filter((task) => task.status === 'in_progress' || (task.status === 'todo' && task.dueDate === today));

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
  photo: string | null;
  lat: number | null;
  lng: number | null;
  threatId: string | null;
  level: string | null;
  note: string;
}

/** Field report checks: a photo, a place (GPS or a chosen pole), the threat and the level. */
export function validateFieldEvent(draft: FieldEventDraft, allowedThreats: readonly string[]): Errors<'photo' | 'location' | 'threat' | 'level' | 'note'> {
  return only({
    photo: draft.photo ? undefined : FIELD_MESSAGES.photoRequired,
    location: draft.lat !== null && draft.lng !== null ? undefined : FIELD_MESSAGES.locationRequired,
    threat: !draft.threatId ? FIELD_MESSAGES.threatRequired : allowedThreats.includes(draft.threatId) ? undefined : FIELD_MESSAGES.threatNotAllowed,
    level: draft.level ? undefined : FIELD_MESSAGES.levelRequired,
    note: draft.note.length > FIELD_CFG.noteMaxLength ? FIELD_MESSAGES.noteTooLong : undefined,
  });
}

export function validateFieldRequest(draft: { eventId: string | null; spanId: string | null; reason: string }): Errors<'event' | 'span' | 'reason'> {
  const reason = draft.reason.trim();
  return only({
    event: draft.eventId ? undefined : FIELD_MESSAGES.eventRequired,
    span: draft.spanId ? undefined : FIELD_MESSAGES.spanRequired,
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

/** A calendar day some days after another, both year month day. */
export function addDays(day: string, count: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}

/**
 * The figures at the top of the field Home, for the person and the team in use: tasks of today, the
 * person's own roller requests still open, and the team's installations in the next seven days.
 */
export function homeSummary(
  tasks: Task[],
  requests: ReadonlyArray<Pick<InstallationRequest, 'threatId' | 'siteId' | 'stage' | 'requestedBy' | 'plannedFor' | 'assignedTeam'>>,
  input: { me: string; team: string | null; siteId: string; today: string },
) {
  const week = addDays(input.today, 7);
  const site = requests.filter((request) => request.threatId === 'animal' && request.siteId === input.siteId);
  return {
    today: todayTasks(tasks, input.today).length,
    myOpenRequests: site.filter((request) => request.requestedBy === input.me && (request.stage === 'Requested' || request.stage === 'Approved')).length,
    nextWeek: site.filter(
      (request) =>
        request.stage === 'Approved' &&
        Boolean(request.plannedFor) &&
        request.plannedFor! >= input.today &&
        request.plannedFor! <= week &&
        (!input.team || !request.assignedTeam || request.assignedTeam === input.team),
    ).length,
  };
}
