/**
 * Types and View Model contracts for the Event Detail domain.
 * Enforces strict data truthfulness: missing values are null, never invented defaults.
 */

import type { SlaComputationResult } from '../config/slaPolicy.ts';

export type RiskLevel = 'Low' | 'Medium' | 'High';
export type AiRiskStatus = 'done' | 'pending' | 'failed';

export interface AiRiskProbabilities {
  Low: number;
  Medium: number;
  High: number;
}

export interface AiRiskAssessment {
  status: AiRiskStatus;
  riskLevel: RiskLevel | null;
  summary: string | null;
  probabilities: AiRiskProbabilities | null;
  confidence: number | null; // 0..1 normalized
  model: string | null;
  summaryModel: string | null;
  criteria: number | string | null;
  analyzedAt?: string | null;
  errorReason?: string | null;
}

export interface DetectorResult {
  detected: boolean | null;
  counts: Record<string, number> | null;
  labels: string[];
  incidents: number | null;
  status: string | null;
  watchCategories: string[];
  watchVersion?: string | null;
  schemaVersion?: number | string | null;
}

export interface UserRiskAdjustment {
  riskLevel: RiskLevel;
  note: string;
  reason: string;
  adjustedBy: string;
  adjustedByRole?: string;
  adjustedAt: string; // ISO string in MYT (+08:00)
  version: number;
  previousLevel: RiskLevel;
  isPreview?: boolean;
}

export interface RiskHistoryEntry {
  id: string;
  kind: 'ai_generated' | 'user_adjusted' | 'restored_ai' | 'ai_reassessed';
  riskLevel: RiskLevel;
  previousLevel?: RiskLevel | null;
  summaryOrNote: string;
  reason?: string | null;
  actor: string;
  actorRole?: string;
  timestamp: string; // ISO string in MYT (+08:00)
  confidence?: number | null;
  model?: string | null;
  version?: number;
}

export interface EventTimelineEntry {
  id: string;
  icon: 'received' | 'classified' | 'acknowledged' | 'case' | 'assigned' | 'note' | 'dismissed' | 'resolved';
  text: string;
  actor: string;
  time: string;
}

export interface VendorDataDTO {
  vendorCode?: string;
  rule?: string;
  ruleId?: string;
  category?: string;
  subCategory?: string;
  vendorPriority?: string | number;
  vendorPriorityColor?: string;
  state?: number | string;
  channel?: string;
  channelId?: string;
  channelType?: string;
  sensorPayload?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface EventDetailDTO {
  id: string;
  type: string;
  source: 'Edge-service' | 'Edge service' | 'Manual' | 'Partner feed' | 'Simulation' | string;
  priority: 'Critical' | 'High' | 'Medium' | 'Low';
  state: 'New' | 'Reviewed' | 'Acknowledged' | 'In case' | 'Assigned' | 'Dismissed' | 'Resolved' | 'Closed';
  status: 'New' | 'Reviewed' | 'Acknowledged' | 'In case' | 'Assigned' | 'Dismissed' | 'Resolved' | 'Closed';
  device: string | null;
  deviceStatus?: 'online' | 'offline' | 'stale';
  asset?: string | null;
  assetType?: string | null;
  poles?: [string, string] | null;
  caseId: string | null;
  captured: string;
  receivedAt?: string | null;
  ingestedAt?: string | null;
  observed?: string | null;
  detection?: string | null;
  ruleCode?: string | null;
  vendorCode?: string | null;
  assignee: string | null;
  acknowledgedAt?: string | null;
  reviewedAt?: string | null;
  slaMinutes?: number;
  snapshots: string[];
  rawJson?: VendorDataDTO | Record<string, unknown>;
  aiRisk?: AiRiskAssessment | null;
  detectorResult?: DetectorResult | null;
  riskAdjustment?: UserRiskAdjustment | null;
  timeline?: EventTimelineEntry[];
  location?: {
    lat: number;
    lng: number;
    label?: string;
    coordinatesText?: string;
  } | null;
  // Optional detection bounding box if supplied by API
  detectionBox?: {
    x: number;
    y: number;
    width: number;
    height: number;
    confidence?: number;
  } | null;
}

export interface EventDetailCapabilities {
  hasMultipleFrames: boolean;
  hasDetectionBox: boolean;
  hasCoordinates: boolean;
  hasVendorData: boolean;
  hasAiRisk: boolean;
  hasDetectorResult: boolean;
  canAcknowledge: boolean;
  canReview: boolean;
  canCreateCase: boolean;
  canAssign: boolean;
  canDismiss: boolean;
  canExport: boolean;
}

export interface EventDetailViewModel {
  id: string;
  formattedId: string;
  type: string;
  source: string;
  priority: 'Critical' | 'High' | 'Medium' | 'Low';
  status: 'New' | 'Reviewed' | 'Acknowledged' | 'In case' | 'Assigned' | 'Dismissed' | 'Resolved' | 'Closed';
  isReviewed: boolean;
  caseId: string | null;
  assignee: string | null;

  // Compatibility fields for subcomponents
  captured?: string;
  device?: string | null;
  asset?: string | null;

  // Truthful timestamps
  capturedAt: Date | null;
  capturedDisplay: string;
  capturedRelative: string;
  receivedAt: Date | null;
  receivedDisplay: string | null;
  ingestedAt: Date | null;
  ingestedDisplay: string | null;
  ingestedRelative: string | null;

  // Detection facts
  detectionRule: string | null;
  observed: string;
  policyNote: string;

  // First-class AI risk & detector output parsed from staging payload
  aiRisk: AiRiskAssessment | null;
  detectorResult: DetectorResult | null;

  // Location metadata
  locationLabel: string | null;
  locationCoords: { lat: number; lng: number } | null;

  // Entity relations
  sourceDevice: {
    id: string;
    name: string;
    status: 'online' | 'offline' | 'stale';
    lat: number | null;
    lng: number | null;
    site?: string;
  } | null;

  affectedAsset: {
    id: string;
    name: string;
    type: string;
    connectingAssets: [string, string] | null;
    lat: number | null;
    lng: number | null;
  } | null;

  // Evidence snapshot
  evidence: {
    snapshots: string[];
    primarySnapshot: string;
    cameraChannel: string | null;
    detectionRule: string | null;
    detectionRegion: {
      x: number;
      y: number;
      width: number;
      height: number;
    } | null;
    confidence: number | null;
    downloadFilename: string;
  };

  // Vendor telemetry (core clean fields + full verbatim Raw payload)
  vendorData: {
    vendorCode: string | null;
    rule: string | null;
    ruleId: string | null;
    category: string | null;
    subCategory: string | null;
    vendorPriority: string | null;
    vendorPriorityColor: string | null;
    state: string | null;
    channel: string | null;
    channelId: string | null;
    channelType: string | null;
    rawJson: Record<string, unknown>;
    rawPayload: Record<string, unknown>;
  };

  // Computed SLA
  sla: SlaComputationResult | null;

  // Lifecycle & Timeline
  timeline: EventTimelineEntry[];

  // Capabilities
  capabilities: EventDetailCapabilities;

  // Provenance flag
  isMock: boolean;
}
