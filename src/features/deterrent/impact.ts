/**
 * Effectiveness of a roller, worked out from its observation records only. An observation is a person
 * who watches the roller for a while and counts two things: the animals that turned back at it, and the
 * animals that still got across. Nothing has to be known about the time before the installation.
 * One observation is a snapshot, so the result is the average over every record since the installation.
 * Pure: no React, no storage. Reached by tests.
 */
import { haversineDistanceMeters } from '../../lib/geo.ts';
import type { CrossingObservation, ObservationStatus, RollerRow } from './types.ts';

export const IMPACT_CFG = {
  /** Days after the installation on which an observation is due. */
  observeDays: [7, 30, 90],
  /** Share of animals that turned back, in percent, from which a roller works, or works partly. */
  workingShare: 70,
  partlyShare: 30,
  /** Choices of the watching time, in minutes. */
  minutes: [15, 30, 60, 120],
  /** A camera inside this distance is shown with the roller. */
  cameraMetres: 200,
} as const;

/** "7, 30 and 90", for sentences about the observation days. */
export const OBSERVE_DAYS_TEXT = `${IMPACT_CFG.observeDays.slice(0, -1).join(', ')} and ${IMPACT_CFG.observeDays.at(-1)}`;

export type ImpactResult = 'working' | 'partly' | 'not_working' | 'waiting';

export const RESULT_LABELS: Record<ImpactResult, string> = {
  working: 'Working',
  partly: 'Partly working',
  not_working: 'Not working',
  waiting: 'No result yet',
};

type Observed = Pick<CrossingObservation, 'phase' | 'minutes' | 'animals' | 'turnedBack' | 'damage' | 'status' | 'observedAt'>;

const newestFirst = (a: Pick<Observed, 'observedAt'>, b: Pick<Observed, 'observedAt'>) => b.observedAt.localeCompare(a.observedAt);
const oneDecimal = (value: number) => Math.round(value * 10) / 10;

/** The records that say something about the roller. A count from before the installation does not. */
export const afterInstallation = <T extends Pick<Observed, 'phase' | 'observedAt'>>(records: readonly T[]): T[] => records.filter((item) => item.phase !== 'before').sort(newestFirst);

/** How many of the animals that came were kept off, in percent. Null when nobody counted both, or no animal came. */
export function turnedBackShare(records: readonly Pick<Observed, 'animals' | 'turnedBack'>[]): number | null {
  const counted = records.filter((item) => item.turnedBack !== undefined);
  const back = counted.reduce((sum, item) => sum + item.turnedBack!, 0);
  const all = back + counted.reduce((sum, item) => sum + item.animals, 0);
  return all ? Math.round((back / all) * 100) : null;
}

export interface ObservationSummary {
  observations: number;
  /** Animals that still got across, and that turned back, over all records. */
  crossed: number;
  turnedBack: number;
  /** Percent of the animals that turned back. */
  share: number | null;
  /** Average number of animals that got across in one hour of watching, over the records with a watching time. */
  perHour: number | null;
  /** Hours of watching behind that average. */
  hours: number;
  damage: number;
  /** Observers who decided that the roller works, and that it does not. */
  successful: number;
  unsuccessful: number;
  firstAt: string | null;
  lastAt: string | null;
}

/** The average of the records since the installation. */
export function summarise(all: readonly Observed[]): ObservationSummary {
  const records = afterInstallation(all);
  const timed = records.filter((item) => item.minutes);
  const minutes = timed.reduce((sum, item) => sum + item.minutes!, 0);
  const sum = (value: (item: Observed) => number | undefined) => records.reduce((total, item) => total + (value(item) ?? 0), 0);
  return {
    observations: records.length,
    crossed: sum((item) => item.animals),
    turnedBack: sum((item) => item.turnedBack),
    share: turnedBackShare(records),
    perHour: minutes ? oneDecimal((timed.reduce((total, item) => total + item.animals, 0) / minutes) * 60) : null,
    hours: oneDecimal(minutes / 60),
    damage: sum((item) => item.damage),
    successful: records.filter((item) => item.status === 'successful').length,
    unsuccessful: records.filter((item) => item.status === 'unsuccessful').length,
    firstAt: records.at(-1)?.observedAt ?? null,
    lastAt: records[0]?.observedAt ?? null,
  };
}

const ofShare = (share: number): ImpactResult => (share >= IMPACT_CFG.workingShare ? 'working' : share >= IMPACT_CFG.partlyShare ? 'partly' : 'not_working');

/**
 * What the records say about one roller. New damage at the latest visit always means it does not work.
 * Otherwise the average share of animals that turned back decides. Records without both counts, such as
 * older ones, count by what the observer decided.
 */
export function impactResult(all: readonly Observed[]): ImpactResult {
  const records = afterInstallation(all);
  if (!records.length) return 'waiting';
  if (records[0].damage) return 'not_working';
  const { share, successful, unsuccessful } = summarise(records);
  if (share !== null) return ofShare(share);
  return successful + unsuccessful ? ofShare((successful / (successful + unsuccessful)) * 100) : 'waiting';
}

/** The status stored with a new observation, worked out from its counts, so nobody has to judge it. */
export function statusOfCounts(counts: Pick<Observed, 'animals' | 'turnedBack' | 'damage'>): ObservationStatus {
  const result = impactResult([{ ...counts, status: 'under_observation', observedAt: '' }]);
  return result === 'working' ? 'successful' : result === 'not_working' ? 'unsuccessful' : 'under_observation';
}

const DAY_MS = 86_400_000;
export const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
/** The calendar day of an observation in MYT. */
export const dayOfObservation = (observedAt: string) => new Date(Date.parse(observedAt) + 8 * 3_600_000).toISOString().slice(0, 10);

/** The next observation of a roller: the first of day 7, 30 and 90 that no record covers. Null when all are done. */
export function nextObservation(installedAt: string, all: readonly Observed[], today: string): { day: number; date: string; overdue: boolean } | null {
  const latest = afterInstallation(all)[0];
  const last = latest && dayOfObservation(latest.observedAt);
  const day = IMPACT_CFG.observeDays.find((days) => !last || addDays(installedAt, days) > last);
  if (!day) return null;
  const date = addDays(installedAt, day);
  return { day, date, overdue: date < today };
}

export interface ImpactRow {
  roller: RollerRow;
  /** Every observation since the installation, newest first. */
  records: CrossingObservation[];
  summary: ObservationSummary;
  result: ImpactResult;
  next: ReturnType<typeof nextObservation>;
  /** The records are examples, not records of a person. */
  sample: boolean;
}

/** One row per roller. A roller without records of its own shows the sample records, marked as sample. */
export function impactRows(rollers: readonly RollerRow[], observations: readonly CrossingObservation[], samples: readonly CrossingObservation[], today: string): ImpactRow[] {
  return rollers.map((roller) => {
    const own = afterInstallation(observations.filter((item) => item.rollerKey === roller.key));
    const records = own.length ? own : afterInstallation(samples.filter((item) => item.rollerKey === roller.key && dayOfObservation(item.observedAt) <= today));
    return { roller, records, summary: summarise(records), result: impactResult(records), next: nextObservation(roller.installedAt, records, today), sample: !own.length && records.length > 0 };
  });
}

/** The figures above the table: every roller together, and how many rollers have each result. */
export function impactSummary(rows: readonly Pick<ImpactRow, 'records' | 'result' | 'next'>[]) {
  const count = (...results: ImpactResult[]) => rows.filter((row) => results.includes(row.result)).length;
  return {
    total: rows.length,
    observed: rows.filter((row) => row.records.length).length,
    all: summarise(rows.flatMap((row) => row.records)),
    working: count('working'),
    attention: count('partly', 'not_working'),
    overdue: rows.filter((row) => row.next?.overdue).length,
  };
}

/** The camera nearest to a roller, when one stands close enough to be of use. */
export function nearestCamera<T extends { lat: number; lng: number }>(roller: Pick<RollerRow, 'lat' | 'lng'>, cameras: readonly T[]): { camera: T; metres: number } | null {
  const near = cameras.map((camera) => ({ camera, metres: Math.round(haversineDistanceMeters(roller, camera)) })).sort((a, b) => a.metres - b.metres)[0];
  return near && near.metres <= IMPACT_CFG.cameraMetres ? near : null;
}
