/**
 * Roller deterrent records (Animal and rodent, Deterrent section): inspections and crossing
 * observations. The rollers themselves come from the asset register. No database exists yet, so
 * the prototype keeps these in this browser.
 */

/** Set when an inspection is completed. */
export type RollerCondition = 'Good' | 'Broken' | 'Under repair';

/** An installed roller of the asset register, with the request that led to it. */
export interface RollerRow {
  /** Register id. */
  key: string;
  code: string;
  requestId: string | null;
  cableCode: string;
  cableId: string | null;
  span: string;
  lengthM: number;
  siteId: string;
  /** Calendar date, year month day. */
  installedAt: string;
  addedAt: string;
  lat: number;
  lng: number;
}

/**
 * An inspection is requested with a reason. A reviewer confirms that it needs maintenance, returns
 * it to the person who asked, or rejects it. A confirmed one is completed with its result.
 */
export type InspectionStatus = 'Requested' | 'Confirmed' | 'Returned' | 'Rejected' | 'Completed';
export type InspectionDecision = 'Confirmed' | 'Returned' | 'Rejected';

export interface RollerInspection {
  id: string;
  rollerKey: string;
  status: InspectionStatus;
  reason: string;
  requestedBy: string;
  requestedAt: string;
  reviewedBy?: string;
  reviewedAt?: string;
  reviewNote?: string;
  /** Calendar date, year month day. Null until the inspection is completed. */
  inspectedAt: string | null;
  inspectedBy: string | null;
  condition: RollerCondition | null;
  findings: string;
}

/** The person who records an observation decides whether the protection works. */
export type ObservationStatus = 'under_observation' | 'successful' | 'unsuccessful';

export interface CrossingObservation {
  id: string;
  rollerKey: string;
  status: ObservationStatus;
  /** Date and time, ISO. */
  observedAt: string;
  animals: number;
  sourceEventId: string;
  note: string;
  imageName: string | null;
  videoName: string | null;
  by: string;
  at: string;
  /** The role in use when it was recorded. */
  role?: string;
  /** Recorded from the field app, where the event is optional. */
  fromField?: boolean;
}

export interface DeterrentDocument {
  schemaVersion: number;
  revision: number;
  inspections: RollerInspection[];
  observations: CrossingObservation[];
  /** The observation status kept on a roller that has no observation records of its own. */
  rollerStatus: Record<string, ObservationStatus>;
}

export interface NewInspectionInput {
  rollerKey: string;
  reason: string;
}

export interface InspectionResultInput {
  condition: RollerCondition | null;
  inspectedAt: string;
  findings: string;
}

export interface NewObservationInput {
  rollerKey: string;
  status: ObservationStatus | null;
  /** Local date and time of the form, year month day T hour minute, in MYT. */
  observedAt: string;
  animals: number | null;
  /** Empty until an event is chosen. */
  sourceEventId: string;
  note: string;
  imageName: string | null;
  videoName: string | null;
  /** The field app records an observation from a cable span; the event is optional there. */
  fromField?: boolean;
}
