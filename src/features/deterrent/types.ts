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
 * An inspection is requested with a reason. A reviewer confirms it with a date and a field team,
 * returns it to the person who asked, or rejects it. A confirmed one is completed with its result.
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
  /** Set when it is confirmed: the planned day, year month day, and the team that goes. */
  plannedFor?: string;
  assignedTeam?: string;
  /** Calendar date, year month day. Null until the inspection is completed. */
  inspectedAt: string | null;
  inspectedBy: string | null;
  condition: RollerCondition | null;
  findings: string;
}

/** The person who records an observation decides whether the protection works. */
export type ObservationStatus = 'under_observation' | 'successful' | 'unsuccessful';

/** What a person counts and finds while watching a roller. The result of the roller is worked out from these. */
interface ObservedDetails {
  /** Older records may hold a count from before the installation, which is never used. New ones are always after. */
  phase?: 'before' | 'after';
  /** How long the person watched the cable. */
  minutes?: number;
  /** Animals that reached the roller and turned back. Left out on older records. */
  turnedBack?: number;
  /** New bite marks or cuts found on the cable. */
  damage?: number;
  /** A resized photo, kept in this browser. */
  photo?: string | null;
}

export interface CrossingObservation extends ObservedDetails {
  id: string;
  rollerKey: string;
  status: ObservationStatus;
  /** Date and time, ISO. */
  observedAt: string;
  /** Animals that still got across. */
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

/** When a confirmed inspection happens, and which field team does it. */
export interface InspectionPlan {
  date: string;
  team: string;
}

export interface InspectionResultInput {
  condition: RollerCondition | null;
  inspectedAt: string;
  findings: string;
}

export interface NewObservationInput extends ObservedDetails {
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
