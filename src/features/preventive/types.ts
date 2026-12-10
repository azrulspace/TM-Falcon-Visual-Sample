/**
 * Preventive work of a threat (developer meeting, Dec 2026): roller installation requests for
 * Animal and rodent, and preventive workflow items started from events. No database exists yet,
 * so the prototype keeps them in this browser.
 */
import type { ThreatId } from '../threats/types.ts';

/** The agreed installation flow: request, approve, schedule, record, complete. */
export type RequestStage = 'Requested' | 'Approved' | 'Scheduled' | 'Recorded' | 'Completed' | 'Rejected';
export type RequestAction = 'approve' | 'reject' | 'schedule' | 'record' | 'complete';

export interface HistoryEntry {
  at: string;
  by: string;
  action: string;
  note?: string;
}

export interface InstallationRecord {
  rollerCode: string;
  /** The roller saved in the asset register, when the register accepted it. */
  protectionId: string | null;
  lengthM: number;
  installedAt: string;
  note: string;
  recordedBy: string;
  recordedAt: string;
}

export interface InstallationRequest {
  id: string;
  threatId: ThreatId;
  siteId: string;
  /** The cable span where rollers are needed (stable code, for example TPG_C001A_FD2). */
  cableCode: string;
  lat: number | null;
  lng: number | null;
  reason: string;
  /** The event that shows the need, when there is one. */
  sourceEventId: string | null;
  stage: RequestStage;
  requestedBy: string;
  requestedAt: string;
  approvedBy?: string;
  approvedAt?: string;
  rejectReason?: string;
  scheduledFor?: string;
  scheduledBy?: string;
  record?: InstallationRecord;
  completedBy?: string;
  completedAt?: string;
  history: HistoryEntry[];
}

export type WorkflowStage = 'To do' | 'In progress' | 'Done';

/** What kind of preventive work an item is (Animal and rodent). */
export type WorkKind = 'inspection' | 'maintenance' | 'replacement' | 'other';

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
  /** Absent on items of threats that do not sort their work by kind. */
  kind?: WorkKind;
  /** The roller the work is for, when there is one. */
  rollerKey?: string | null;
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
  cableCode: string;
  lat: number | null;
  lng: number | null;
  reason: string;
  sourceEventId: string | null;
}

export interface NewWorkflowInput {
  threatId: ThreatId;
  title: string;
  sourceEventId: string | null;
  assignee: string;
  dueDate: string;
  note: string;
  kind?: WorkKind;
  rollerKey?: string | null;
}
