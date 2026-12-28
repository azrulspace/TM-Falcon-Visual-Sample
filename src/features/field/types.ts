/**
 * Field Team mode types. The records themselves live in the stores that already exist
 * (preventive, deterrent, assets, manual events); this module adds the session role, the derived
 * tasks, the AI risk areas and the offline queue.
 */
import type { UserRole } from '../../lib/permissions.ts';

/** The roles a person can view the system as. */
export type SessionRole = Extract<UserRole, 'Admin' | 'Operator' | 'Field'>;

export interface FieldUser {
  id: string;
  name: string;
  role: UserRole;
  /** The sample account label this user signs in with. */
  accountLabel: string;
  teamName: string | null;
  siteId: string;
  canSwitchRole: boolean;
}

export interface SessionState {
  /** The role the actual user views the system as, or null for their own role. */
  viewAsRole: SessionRole | null;
  /** The field team an Admin views the field app as. Null keeps the default team. */
  viewAsTeam?: string | null;
}

export type TaskType = 'inspection' | 'installation' | 'verify_event';
export type TaskStatus = 'todo' | 'in_progress' | 'done';

/** A task of a field team. Derived from the records, never stored on its own. */
export interface Task {
  id: string;
  type: TaskType;
  title: string;
  /** The code people say: the request or the roller. */
  code: string;
  /** Where the work is. Null when the roller is not in the register. */
  place: { lat: number; lng: number } | null;
  /** Cable span id in the asset register, when the task is on one. */
  spanId: string | null;
  /** Calendar date, year month day. */
  dueDate: string;
  status: TaskStatus;
  assigneeTeam: string | null;
  /** The record the task comes from: a request, an inspection or an event. */
  sourceId: string;
}

export type AiInsightKind = 'high_risk_zone' | 'priority_site';

/** A street of the forecast worth checking. High at or above the high risk line, medium below it. */
export interface AiInsight {
  kind: AiInsightKind;
  street: string;
  /** Chance of at least one fault ticket in a year, 0 to 100. */
  chanceYearPct: number;
  reason: string;
  /** Cabinets the street passes, without the site prefix. */
  cabinets: string[];
}

export type InspectionResult = 'pass' | 'issue';

export interface InspectionItemInput {
  label: string;
  result: InspectionResult | null;
  photo: string | null;
}

/** Where a request came from on the field app. */
export type RequestSource = 'field_report' | 'ai_priority_site' | 'map';

/** A write made while offline, sent in order once the device is online again. */
export interface QueuedAction {
  id: string;
  kind: 'event' | 'request' | 'observation' | 'inspection' | 'installation' | 'inspection_request' | 'inspection_review' | 'blocked';
  /** What the person sees in the queue. */
  label: string;
  payload: unknown;
  queuedAt: string;
  error?: string;
}
