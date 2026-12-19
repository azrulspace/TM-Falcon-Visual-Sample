/**
 * Preventive work of a threat: protection requests of Animal and rodent (staging, Dec 2026) and
 * the preventive workflow items started from events of Theft and vandalism. No database exists
 * yet, so the prototype keeps them in this browser.
 */
import type { UserRole } from '../../lib/permissions.ts';
import type { ThreatId } from '../threats/types.ts';

/** The three steps of a protection request, as staging runs them. */
export type RequestStage = 'Requested' | 'Approved' | 'Completed' | 'Rejected';
/** Approving sets the installation date; saving the installation record completes the request. */
export type RequestAction = 'approve' | 'reject' | 'record';

export interface HistoryEntry {
  at: string;
  by: string;
  action: string;
  note?: string;
  /** The role in use when the step was taken, for example Field while an Admin views as Field. */
  role?: UserRole;
}

/** Where a request came from: a field report, an AI assist priority site, or the map. */
export type RequestSource = 'field_report' | 'ai_priority_site' | 'map';

export interface InstallationRecord {
  rollerCode: string;
  /** The protection saved in the asset register. */
  protectionId: string;
  recordedBy: string;
  recordedAt: string;
  /** Set when the field app records the installation. */
  rollerCount?: number;
  protectedLengthM?: number;
  /** Every roller saved for this installation, the first one included. */
  rollerCodes?: string[];
  photosBefore?: string[];
  photosAfter?: string[];
}

/** What the event said when the request was sent, so the request reads the same later. */
export interface RequestEvent {
  id: string;
  type: string;
  capturedAt: string;
  device: string | null;
  level: 'High' | 'Medium' | 'Low' | null;
}

export interface InstallationRequest {
  id: string;
  threatId: ThreatId;
  siteId: string;
  /** The place of the event. */
  lat: number;
  lng: number;
  reason: string;
  event: RequestEvent;
  stage: RequestStage;
  requestedBy: string;
  requestedAt: string;
  approvedBy?: string;
  approvedAt?: string;
  /** The planned installation date, year month day. Set when the request is approved. */
  plannedFor?: string;
  rejectedBy?: string;
  rejectedAt?: string;
  rejectReason?: string;
  record?: InstallationRecord;
  /** Where the request came from. Staging requests have none. */
  source?: RequestSource;
  /** The cable span chosen for the rollers, an asset register id. */
  cableId?: string;
  /** The street of an AI assist priority site. */
  street?: string;
  /** The field team that installs. Unset until a team is given on approval. */
  assignedTeam?: string;
  /** Every step, newest first. Staging requests start with none. */
  history?: HistoryEntry[];
}

export type WorkflowStage = 'To do' | 'In progress' | 'Done';

export interface WorkflowItem {
  id: string;
  threatId: ThreatId;
  title: string;
  /** Event to workflow: the event this work comes from. */
  sourceEventId: string | null;
  stage: WorkflowStage;
  assignee: string;
  dueDate: string;
  note: string;
  createdBy: string;
  createdAt: string;
  history: HistoryEntry[];
}

export interface PreventiveDocument {
  schemaVersion: number;
  revision: number;
  requests: InstallationRequest[];
  workflow: WorkflowItem[];
}

export interface NewRequestInput {
  threatId: ThreatId;
  siteId: string;
  /** Null until an event is chosen. */
  event: (RequestEvent & { lat: number; lng: number }) | null;
  reason: string;
  source?: RequestSource;
  cableId?: string;
  street?: string;
}

export interface NewWorkflowInput {
  threatId: ThreatId;
  title: string;
  sourceEventId: string | null;
  assignee: string;
  dueDate: string;
  note: string;
}
