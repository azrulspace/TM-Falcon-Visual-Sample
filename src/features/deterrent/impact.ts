/**
 * Before and after of an installation: checks made at the place before the rollers went on, against
 * checks made after. A check is a person who watches the cable for a while and counts the animals
 * that cross. Counts are compared per hour of watching, so a short and a long check are comparable.
 * Pure: no React, no storage. Reached by tests.
 */
import type { CrossingObservation, ObservationStatus, RollerRow } from './types.ts';

export const IMPACT_CFG = {
  /** Days after the installation on which a check is due. */
  checkDays: [7, 30, 90],
  /** Fewer crossings by this share, with no new damage, counts as working. */
  workingDrop: 50,
  /** Choices of the watching time, in minutes. */
  minutes: [15, 30, 60, 120],
} as const;

export type ImpactResult = 'working' | 'partly' | 'not_working' | 'waiting' | 'no_before';

export const RESULT_LABELS: Record<ImpactResult, string> = {
  working: 'Working',
  partly: 'Some improvement',
  not_working: 'Not working',
  waiting: 'Waiting for a check',
  no_before: 'No before check',
};

type Check = Pick<CrossingObservation, 'phase' | 'minutes' | 'animals' | 'damage' | 'status' | 'observedAt'>;

/** Animals that crossed per hour of watching, or null when the watching time was not recorded. */
export const crossingsPerHour = (check: Pick<Check, 'animals' | 'minutes'>) => (check.minutes ? Math.round((check.animals / check.minutes) * 600) / 10 : null);

export const isBefore = (check: Pick<Check, 'phase'>) => check.phase === 'before';

const newestFirst = (a: Check, b: Check) => b.observedAt.localeCompare(a.observedAt);

/** The two checks that are compared: the last one before the installation, and the latest one after. */
export function comparedChecks<T extends Check>(checks: readonly T[]): { before: T | null; after: T | null } {
  const sorted = [...checks].sort(newestFirst);
  return { before: sorted.find((item) => isBefore(item) && item.minutes) ?? null, after: sorted.find((item) => !isBefore(item)) ?? null };
}

/** Change in percent from the before check. Minus means fewer crossings. Null when it cannot be computed. */
export function changePercent(before: Check | null, after: Check | null): number | null {
  const [from, to] = [before && crossingsPerHour(before), after && crossingsPerHour(after)];
  if (from === null || to === null || from === 0) return null;
  return Math.round(((to - from) / from) * 100);
}

/**
 * What the checks say about one installation. New damage always means it does not work. With no before
 * count there is nothing to compare, except when the field team judged the crossing itself.
 */
export function impactResult(checks: readonly Check[]): ImpactResult {
  const { before, after } = comparedChecks(checks);
  if (!after) return before ? 'waiting' : 'no_before';
  if (after.damage) return 'not_working';
  if (!before || !after.minutes) return after.status === 'successful' ? 'working' : after.status === 'unsuccessful' ? 'not_working' : before ? 'waiting' : 'no_before';
  const change = changePercent(before, after);
  if (change === null) return after.animals === 0 ? 'working' : 'not_working';
  return change <= -IMPACT_CFG.workingDrop ? 'working' : change < 0 ? 'partly' : 'not_working';
}

/** The observation status that is stored with a new after check, so the older counts stay right. */
export function statusOfCheck(check: Pick<Check, 'phase' | 'minutes' | 'animals' | 'damage'>, before: Check | null): ObservationStatus {
  if (isBefore(check)) return 'under_observation';
  const result = impactResult([{ ...check, status: 'under_observation', observedAt: '9' }, ...(before ? [before] : [])]);
  return result === 'working' ? 'successful' : result === 'not_working' ? 'unsuccessful' : 'under_observation';
}

const DAY_MS = 86_400_000;
const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
/** The calendar day of a check in MYT. */
export const dayOfCheck = (observedAt: string) => new Date(Date.parse(observedAt) + 8 * 3_600_000).toISOString().slice(0, 10);

/** The next check of an installation: the first of day 7, 30 and 90 that no after check covers. Null when all are done. */
export function nextCheck(installedAt: string, checks: readonly Check[], today: string): { day: number; date: string; overdue: boolean } | null {
  const last = checks.filter((item) => !isBefore(item)).map((item) => dayOfCheck(item.observedAt)).sort().at(-1);
  const day = IMPACT_CFG.checkDays.find((days) => !last || addDays(installedAt, days) > last);
  if (!day) return null;
  const date = addDays(installedAt, day);
  return { day, date, overdue: date < today };
}

export interface ImpactRow<T extends Check = CrossingObservation> {
  roller: RollerRow;
  checks: T[];
  before: T | null;
  after: T | null;
  change: number | null;
  result: ImpactResult;
  next: ReturnType<typeof nextCheck>;
  /** The checks are examples, not records of a person. */
  sample: boolean;
}

/** One comparison per roller. A roller without checks of its own shows the sample checks, marked as sample. */
export function impactRows(rollers: readonly RollerRow[], observations: readonly CrossingObservation[], samples: readonly CrossingObservation[], today: string): ImpactRow[] {
  return rollers.map((roller) => {
    const own = observations.filter((item) => item.rollerKey === roller.key);
    const checks = [...(own.length ? own : samples.filter((item) => item.rollerKey === roller.key && dayOfCheck(item.observedAt) <= today))].sort(newestFirst);
    const { before, after } = comparedChecks(checks);
    return { roller, checks, before, after, change: changePercent(before, after), result: impactResult(checks), next: nextCheck(roller.installedAt, checks, today), sample: !own.length && checks.length > 0 };
  });
}

/** How many installations have each result, for the figures above the table. */
export function impactSummary(rows: readonly Pick<ImpactRow, 'result' | 'next'>[]) {
  const count = (...results: ImpactResult[]) => rows.filter((row) => results.includes(row.result)).length;
  return { total: rows.length, compared: count('working', 'partly', 'not_working'), working: count('working'), attention: count('partly', 'not_working'), overdue: rows.filter((row) => row.next?.overdue).length };
}

/** Said beside the figures while sample checks are counted in them, or null when every count is real. */
export function sampleNote(rows: readonly Pick<ImpactRow, 'result' | 'sample'>[]): string | null {
  const compared = rows.filter((row) => row.result === 'working' || row.result === 'partly' || row.result === 'not_working');
  const samples = compared.filter((row) => row.sample).length;
  if (!samples) return null;
  if (samples === compared.length) return 'Sample figures: no real check is recorded yet.';
  return `${samples} of ${compared.length} compared installations ${samples === 1 ? 'uses' : 'use'} sample counts.`;
}
