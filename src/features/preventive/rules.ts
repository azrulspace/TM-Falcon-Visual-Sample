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
export const REQUEST_TRANSITIONS: Record<RequestAction, { from: RequestStage; to: RequestStage; requires: ThreatFunction[] }> = {
  approve: { from: 'Requested', to: 'Approved', requires: ['preventive.approve'] },
  reject: { from: 'Requested', to: 'Rejected', requires: ['preventive.approve'] },
  schedule: { from: 'Approved', to: 'Scheduled', requires: ['preventive.approve'] },
  record: { from: 'Scheduled', to: 'Recorded', requires: ['preventive.record'] },
  complete: { from: 'Recorded', to: 'Completed', requires: ['preventive.approve', 'preventive.record'] },
};

/** Whether a role may take an action on a request at its current stage. */
export function canTakeAction(role: UserRole, request: Pick<InstallationRequest, 'threatId' | 'stage'>, action: RequestAction): boolean {
  const rule = REQUEST_TRANSITIONS[action];
  return request.stage === rule.from && rule.requires.some((fn) => canThreat(role, request.threatId, fn));
}

/** The actions a role can take now, in the order they appear. */
export function availableActions(role: UserRole, request: Pick<InstallationRequest, 'threatId' | 'stage'>): RequestAction[] {
  return (Object.keys(REQUEST_TRANSITIONS) as RequestAction[]).filter((action) => canTakeAction(role, request, action));
}

/** Index of a stage in the tracker; a rejected request stops after Requested. */
export function stepIndex(stage: RequestStage): number {
  return stage === 'Rejected' ? 0 : PREVENTIVE_CFG.requestSteps.indexOf(stage);
}

/** Open means not completed and not rejected. */
export const isOpenRequest = (request: Pick<InstallationRequest, 'stage'>) => request.stage !== 'Completed' && request.stage !== 'Rejected';

/** Who is expected to act next, in plain words. */
export function nextActor(stage: RequestStage): string {
  if (stage === 'Requested') return 'Waiting for an operator to approve';
  if (stage === 'Approved') return 'Waiting for an operator to arrange the date';
  if (stage === 'Scheduled') return 'Waiting for an admin to insert the installation record';
  if (stage === 'Recorded') return 'Waiting for the installation to be completed';
  if (stage === 'Completed') return 'Installation complete';
  return 'Rejected';
}

export function validateNewRequest(input: NewRequestInput): Partial<Record<'cableCode' | 'reason', string>> {
  const errors: Partial<Record<'cableCode' | 'reason', string>> = {};
  if (!input.cableCode) errors.cableCode = PREVENTIVE_MESSAGES.cableRequired;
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

/** An installation is recorded after it happened: a length above zero and a date that is not in the future. */
export function validateRecord(input: { lengthM: number | null; installedAt: string }, today?: string): Partial<Record<'lengthM' | 'installedAt', string>> {
  const errors: Partial<Record<'lengthM' | 'installedAt', string>> = {};
  if (input.lengthM === null || !Number.isFinite(input.lengthM) || input.lengthM <= 0) errors.lengthM = PREVENTIVE_MESSAGES.lengthRequired;
  if (!input.installedAt) errors.installedAt = PREVENTIVE_MESSAGES.installedRequired;
  else if (today && input.installedAt > today) errors.installedAt = PREVENTIVE_MESSAGES.installedInFuture;
  return errors;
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

/** Next id with a prefix, for example REQ-0004 after REQ-0003. */
export function nextId(prefix: string, ids: string[]): string {
  const max = ids.reduce((value, id) => Math.max(value, Number(id.replace(/\D/g, '')) || 0), 0);
  return `${prefix}-${String(max + 1).padStart(4, '0')}`;
}
