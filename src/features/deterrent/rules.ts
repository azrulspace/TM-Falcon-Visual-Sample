/** Pure rules of the roller records: the roller list, latest condition, crossing counts and validation. */
import type { Cable, PassiveProtection } from '../assets/types.ts';
import type { InstallationRequest } from '../preventive/types.ts';
import { DETERRENT_CFG, DETERRENT_MESSAGES } from './config.ts';
import type { CrossingObservation, NewInspectionInput, NewObservationInput, RollerInspection, RollerRow } from './types.ts';

/**
 * Every installed roller, newest first: the register rollers joined with the request each one came
 * from, then the installations recorded on a request that the register does not hold.
 */
export function rollerRows(protections: PassiveProtection[], cables: Cable[], requests: InstallationRequest[]): RollerRow[] {
  const byId = new Map(cables.map((cable) => [cable.id, cable]));
  const byProtection = new Map(requests.filter((item) => item.record?.protectionId).map((item) => [item.record!.protectionId!, item.id]));
  const fromRegister: RollerRow[] = protections
    .filter((item) => !item.deleted)
    .map((item) => {
      const cable = byId.get(item.cableId);
      return {
        key: item.id,
        code: item.code,
        protectionId: item.id,
        requestId: byProtection.get(item.id) ?? null,
        cableCode: cable?.code ?? 'Deleted cable',
        cableId: cable?.id ?? null,
        span: item.spanLabel,
        lengthM: item.lengthM,
        siteId: item.siteId,
        installedAt: item.installedAt,
      };
    });
  const fromRequests: RollerRow[] = requests
    .filter((item) => item.record && !item.record.protectionId)
    .map((item) => {
      const cable = cables.find((entry) => entry.code === item.cableCode);
      return {
        key: item.id,
        code: null,
        protectionId: null,
        requestId: item.id,
        cableCode: item.cableCode,
        cableId: cable?.id ?? null,
        span: cable?.spanLabel ?? null,
        lengthM: item.record!.lengthM,
        siteId: item.siteId,
        installedAt: item.record!.installedAt,
      };
    });
  return [...fromRegister, ...fromRequests].sort((a, b) => b.installedAt.localeCompare(a.installedAt));
}

/** A name for a roller in lists and forms. */
export const rollerName = (row: Pick<RollerRow, 'code' | 'cableCode'>) => (row.code ? `${row.code} on ${row.cableCode}` : `Rollers on ${row.cableCode}`);

export function latestInspection(inspections: RollerInspection[], rollerKey: string): RollerInspection | null {
  return (
    inspections
      .filter((item) => item.rollerKey === rollerKey)
      .sort((a, b) => b.inspectedAt.localeCompare(a.inspectedAt) || b.at.localeCompare(a.at))[0] ?? null
  );
}

export function crossingSummary(observations: Pick<CrossingObservation, 'result'>[]) {
  const successful = observations.filter((item) => item.result === 'successful').length;
  const unsuccessful = observations.length - successful;
  return { total: observations.length, successful, unsuccessful, stoppedShare: observations.length ? Math.round((unsuccessful / observations.length) * 100) : null };
}

/** One line per cable that carries rollers. */
export function protectedCables(rows: RollerRow[], inspections: RollerInspection[]) {
  const codes = [...new Set(rows.map((row) => row.cableCode))];
  return codes.map((cableCode) => {
    const own = rows.filter((row) => row.cableCode === cableCode);
    const conditions = own.map((row) => latestInspection(inspections, row.key)?.condition ?? null);
    const worst = [...DETERRENT_CFG.conditions].reverse().find((condition) => conditions.includes(condition)) ?? null;
    return {
      cableCode,
      cableId: own[0].cableId,
      span: own[0].span,
      siteId: own[0].siteId,
      rollers: own.length,
      lengthM: own.reduce((sum, row) => sum + (row.lengthM ?? 0), 0),
      lastInstalled: own.map((row) => row.installedAt).sort().at(-1)!,
      /** Register rollers on this span, for the Asset Maps link. */
      protectionIds: own.flatMap((row) => (row.protectionId ? [row.protectionId] : [])),
      /** The worst latest condition of its rollers. */
      condition: worst,
    };
  });
}

type DateErrors<K extends string> = Partial<Record<K, string>>;

function checkDate(value: string, today: string): string | undefined {
  if (!value) return DETERRENT_MESSAGES.dateRequired;
  return value > today ? DETERRENT_MESSAGES.dateInFuture : undefined;
}

export function validateInspection(input: NewInspectionInput, today: string): DateErrors<'rollerKey' | 'inspectedAt' | 'note'> {
  const errors: DateErrors<'rollerKey' | 'inspectedAt' | 'note'> = {};
  if (!input.rollerKey) errors.rollerKey = DETERRENT_MESSAGES.rollerRequired;
  const date = checkDate(input.inspectedAt, today);
  if (date) errors.inspectedAt = date;
  if (!input.note.trim()) errors.note = DETERRENT_MESSAGES.remarkRequired;
  else if (input.note.length > DETERRENT_CFG.noteMaxLength) errors.note = DETERRENT_MESSAGES.noteTooLong;
  return errors;
}

export function validateObservation(input: NewObservationInput, today: string): DateErrors<'rollerKey' | 'observedAt' | 'animals' | 'note'> {
  const errors: DateErrors<'rollerKey' | 'observedAt' | 'animals' | 'note'> = {};
  if (!input.rollerKey) errors.rollerKey = DETERRENT_MESSAGES.rollerRequired;
  const date = checkDate(input.observedAt, today);
  if (date) errors.observedAt = date;
  if (input.animals === null || !Number.isInteger(input.animals) || input.animals < 1) errors.animals = DETERRENT_MESSAGES.animalsRequired;
  if (input.note.length > DETERRENT_CFG.noteMaxLength) errors.note = DETERRENT_MESSAGES.noteTooLong;
  return errors;
}
