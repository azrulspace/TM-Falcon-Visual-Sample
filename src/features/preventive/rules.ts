/**
 * Pure rules of preventive work: which step a role may take, validation and next stages.
 * No React, testable. The local adapter repeats every check on save, the way a server would.
 */
import type { UserRole } from '../../lib/permissions.ts';
import { canThreat, workflowNeedsEvent } from '../threats/rules.ts';
import type { ThreatFunction } from '../threats/types.ts';
import { PREVENTIVE_CFG, PREVENTIVE_MESSAGES } from './config.ts';
import type { InstallationRequest, NewRequestInput, NewWorkflowInput, RequestAction, RequestStage, WorkflowStage } from './types.ts';

/** The stage each action needs, and the stage it leads to. */
export const REQUEST_TRANSITIONS: Record<RequestAction, { from: RequestStage; to: RequestStage; requires: ThreatFunction }> = {
  approve: { from: 'Requested', to: 'Approved', requires: 'preventive.approve' },
  reject: { from: 'Requested', to: 'Rejected', requires: 'preventive.approve' },
  record: { from: 'Approved', to: 'Completed', requires: 'preventive.record' },
};

/** Whether a role may take an action on a request at its current stage. */
export function canTakeAction(role: UserRole, request: Pick<InstallationRequest, 'threatId' | 'stage'>, action: RequestAction): boolean {
  const rule = REQUEST_TRANSITIONS[action];
  return request.stage === rule.from && canThreat(role, request.threatId, rule.requires);
}

/** The actions a role can take now, in the order they appear. */
export function availableActions(role: UserRole, request: Pick<InstallationRequest, 'threatId' | 'stage'>): RequestAction[] {
  return (Object.keys(REQUEST_TRANSITIONS) as RequestAction[]).filter((action) => canTakeAction(role, request, action));
}

/** Open means not completed and not rejected. */
export const isOpenRequest = (request: Pick<InstallationRequest, 'stage'>) => request.stage === 'Requested' || request.stage === 'Approved';

/** Approved requests by installation date, the earliest first. */
export const scheduledRequests = (requests: InstallationRequest[]) =>
  requests.filter((item) => item.stage === 'Approved').sort((a, b) => (a.plannedFor ?? '').localeCompare(b.plannedFor ?? '') || a.id.localeCompare(b.id));

const STAGE_ORDER: Record<RequestStage, number> = { Requested: 0, Approved: 1, Completed: 2, Rejected: 2 };

/** Requests in the order an operator works: to approve first, then by installation date (late work leads), then the rest, newest first. */
export const requestsInOrder = (requests: readonly InstallationRequest[]): InstallationRequest[] =>
  [...requests].sort(
    (a, b) =>
      STAGE_ORDER[a.stage] - STAGE_ORDER[b.stage] ||
      (a.stage === 'Approved' ? (a.plannedFor ?? '').localeCompare(b.plannedFor ?? '') : 0) ||
      Date.parse(b.requestedAt) - Date.parse(a.requestedAt) ||
      b.id.localeCompare(a.id),
  );

/** What the Requests page shows, from its address. Unknown values are ignored. */
export function parseRequestView(params: URLSearchParams): { view: 'list' | 'calendar'; stage: RequestStage | null } {
  const stage = params.get('stage');
  return { view: params.get('view') === 'calendar' ? 'calendar' : 'list', stage: stage && Object.hasOwn(STAGE_ORDER, stage) ? (stage as RequestStage) : null };
}

export function validateNewRequest(input: NewRequestInput): Partial<Record<'event' | 'reason', string>> {
  const errors: Partial<Record<'event' | 'reason', string>> = {};
  if (!input.event) errors.event = PREVENTIVE_MESSAGES.requestEventRequired;
  if (!input.reason.trim()) errors.reason = PREVENTIVE_MESSAGES.reasonRequired;
  else if (input.reason.trim().length > PREVENTIVE_CFG.reasonMaxLength) errors.reason = PREVENTIVE_MESSAGES.reasonTooLong;
  return errors;
}

/** A schedule date is a calendar date (year month day), today or later in MYT. */
export function validateSchedule(date: string, today: string): string | undefined {
  if (!date) return PREVENTIVE_MESSAGES.dateRequired;
  if (date < today) return PREVENTIVE_MESSAGES.dateInPast;
  return undefined;
}

export function validateWorkflow(input: NewWorkflowInput): Partial<Record<'title' | 'assignee' | 'sourceEventId', string>> {
  const errors: Partial<Record<'title' | 'assignee' | 'sourceEventId', string>> = {};
  if (workflowNeedsEvent(input.threatId) && !input.sourceEventId) errors.sourceEventId = PREVENTIVE_MESSAGES.eventRequired;
  if (!input.title.trim()) errors.title = PREVENTIVE_MESSAGES.titleRequired;
  else if (input.title.trim().length > PREVENTIVE_CFG.titleMaxLength) errors.title = PREVENTIVE_MESSAGES.titleTooLong;
  if (!input.assignee.trim()) errors.assignee = PREVENTIVE_MESSAGES.assigneeRequired;
  return errors;
}

/** The workflow stage one step forward or back. */
export function moveStage(stage: WorkflowStage, direction: 1 | -1): WorkflowStage | null {
  const stages = PREVENTIVE_CFG.workflowStages;
  const next = stages.indexOf(stage) + direction;
  return next >= 0 && next < stages.length ? stages[next] : null;
}

/** Today in MYT as a calendar date. */
export function todayMyt(now: Date): string {
  return new Date(now.getTime() + 8 * 3_600_000).toISOString().slice(0, 10);
}

/** Next id with a prefix, for example PPR-0004 after PPR-0003. */
export function nextId(prefix: string, ids: string[]): string {
  const max = ids.reduce((value, id) => Math.max(value, Number(id.replace(/\D/g, '')) || 0), 0);
  return `${prefix}-${String(max + 1).padStart(4, '0')}`;
}

/** Where an installation date stands against today (both YYYY-MM-DD): how many days late or ahead. */
export function dueState(plannedFor: string, today: string): { state: 'overdue' | 'today' | 'upcoming'; days: number } {
  const days = Math.round((Date.parse(plannedFor) - Date.parse(today)) / 86_400_000);
  return { state: days < 0 ? 'overdue' : days === 0 ? 'today' : 'upcoming', days: Math.abs(days) };
}
