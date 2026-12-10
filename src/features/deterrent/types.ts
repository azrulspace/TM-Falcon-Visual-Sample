/**
 * Roller deterrent records (Animal and rodent, Deterrent section): condition inspections and
 * crossing observations. The rollers themselves come from the asset register and the
 * installation requests. No database exists yet, so the prototype keeps these in this browser.
 */

/** Set at inspection. A roller that needs maintenance is fixed by installing it again (a new installation request). */
export type RollerCondition = 'Good' | 'Needs maintenance';

/** An installed roller, from the asset register or from a request the register does not hold. */
export interface RollerRow {
  /** Register id, or the request id when the register has no roller for it. */
  key: string;
  code: string | null;
  protectionId: string | null;
  requestId: string | null;
  cableCode: string;
  cableId: string | null;
  span: string | null;
  lengthM: number | null;
  siteId: string;
  /** Calendar date, year month day. */
  installedAt: string;
}

export interface RollerInspection {
  id: string;
  rollerKey: string;
  condition: RollerCondition;
  /** Calendar date, year month day. */
  inspectedAt: string;
  /** Why the roller got this status (required). */
  note: string;
  by: string;
  at: string;
}

/** An animal tried to cross a roller. Successful means it got across; unsuccessful means it did not. */
export type CrossingResult = 'successful' | 'unsuccessful';

export interface CrossingObservation {
  id: string;
  rollerKey: string;
  result: CrossingResult;
  /** Calendar date, year month day. */
  observedAt: string;
  animals: number;
  sourceEventId: string | null;
  note: string;
  by: string;
  at: string;
}

export interface DeterrentDocument {
  schemaVersion: number;
  revision: number;
  inspections: RollerInspection[];
  observations: CrossingObservation[];
}

export type NewInspectionInput = Pick<RollerInspection, 'rollerKey' | 'condition' | 'inspectedAt' | 'note'>;
export type NewObservationInput = Pick<CrossingObservation, 'rollerKey' | 'result' | 'observedAt' | 'sourceEventId' | 'note'> & { animals: number | null };
