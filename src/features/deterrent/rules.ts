/** Pure rules of the roller records: the roller list, latest inspection, crossing counts and validation. */
import type { Cable, PassiveProtection } from '../assets/types.ts';
import { haversineDistanceMeters } from '../../lib/geo.ts';
import type { InstallationRequest } from '../preventive/types.ts';
import { DETERRENT_CFG, DETERRENT_MESSAGES } from './config.ts';
import type { CrossingObservation, DeterrentDocument, InspectionDecision, InspectionPlan, InspectionResultInput, NewInspectionInput, NewObservationInput, ObservationStatus, RollerInspection, RollerRow } from './types.ts';

/** Every installed roller of the register in code order, with the request each one came from. */
export function rollerRows(protections: PassiveProtection[], cables: Cable[], requests: Pick<InstallationRequest, 'id' | 'record'>[]): RollerRow[] {
  const byId = new Map(cables.map((cable) => [cable.id, cable]));
  const requestOf = new Map(requests.flatMap((item) => (item.record ? [[item.record.protectionId, item.id] as const] : [])));
  return protections
    .filter((item) => !item.deleted)
    .map((item) => ({
      key: item.id,
      code: item.code,
      requestId: requestOf.get(item.id) ?? null,
      cableCode: byId.get(item.cableId)?.code ?? 'Deleted cable',
      cableId: byId.get(item.cableId)?.id ?? null,
      span: item.spanLabel,
      lengthM: item.lengthM,
      siteId: item.siteId,
      installedAt: item.installedAt,
      addedAt: item.addedAt ?? item.updatedAt,
      lat: item.lat,
      lng: item.lng,
    }))
    .sort((a, b) => a.code.localeCompare(b.code));
}

/** A name for a roller in lists and forms. */
export const rollerName = (row: Pick<RollerRow, 'code' | 'span'>) => `${row.code} · FDCBL · ${row.span}`;

/** The completed inspection that gives a roller its condition. */
export function latestInspection(inspections: RollerInspection[], rollerKey: string): RollerInspection | null {
  return (
    inspections
      .filter((item) => item.rollerKey === rollerKey && item.status === 'Completed')
      .sort((a, b) => (b.inspectedAt ?? '').localeCompare(a.inspectedAt ?? '') || b.id.localeCompare(a.id))[0] ?? null
  );
}

const isOpen = (item: RollerInspection) => item.status === 'Requested' || item.status === 'Confirmed' || item.status === 'Returned';

/** The inspection a roller waits for, if there is one. */
export const openInspection = (inspections: RollerInspection[], rollerKey: string) => inspections.find((item) => item.rollerKey === rollerKey && isOpen(item)) ?? null;

/** The inspections of one roller, newest first. */
export const inspectionsOf = (inspections: RollerInspection[], rollerKey: string) => inspections.filter((item) => item.rollerKey === rollerKey).sort((a, b) => b.id.localeCompare(a.id));

/** The newest observation status of a roller, or null when nothing was observed. */
export function observationStatus(doc: Pick<DeterrentDocument, 'observations' | 'rollerStatus'>, rollerKey: string): ObservationStatus | null {
  const latest = doc.observations.filter((item) => item.rollerKey === rollerKey && item.phase !== 'before').sort((a, b) => b.observedAt.localeCompare(a.observedAt))[0];
  return latest?.status ?? doc.rollerStatus[rollerKey] ?? null;
}

/** Counts of recorded observations. The rate leaves out the ones still under observation. */
export function crossingSummary(all: Pick<CrossingObservation, 'status' | 'phase'>[]) {
  // A count from before the installation says nothing about the roller.
  const observations = all.filter((item) => item.phase !== 'before');
  const count = (status: ObservationStatus) => observations.filter((item) => item.status === status).length;
  const [successful, unsuccessful] = [count('successful'), count('unsuccessful')];
  const decided = successful + unsuccessful;
  return { total: observations.length, successful, unsuccessful, successRate: decided ? Math.round((successful / decided) * 100) : null };
}

/** One line per cable that carries rollers, the most recently installed first. */
export function protectedCables(rows: RollerRow[]) {
  const groups = new Map<string, RollerRow[]>();
  for (const row of rows) groups.set(row.cableId ?? row.cableCode, [...(groups.get(row.cableId ?? row.cableCode) ?? []), row]);
  return [...groups.values()]
    .map((own) => ({
      cableCode: own[0].cableCode,
      cableId: own[0].cableId,
      siteId: own[0].siteId,
      rollers: own.length,
      lengthM: own.reduce((sum, row) => sum + row.lengthM, 0),
      lastInstalled: own.map((row) => row.installedAt).sort().at(-1)!,
    }))
    .sort((a, b) => b.lastInstalled.localeCompare(a.lastInstalled));
}

/** Rollers within the given distance of a place, the nearest first. */
export function nearbyRollers(rows: RollerRow[], place: { lat: number; lng: number }, exceptKey?: string): Array<RollerRow & { metres: number }> {
  return rows
    .filter((row) => row.key !== exceptKey)
    .map((row) => ({ ...row, metres: haversineDistanceMeters(place, row) }))
    .filter((row) => row.metres <= DETERRENT_CFG.nearbyMetres)
    .sort((a, b) => a.metres - b.metres || a.code.localeCompare(b.code))
    .map((row) => ({ ...row, metres: Math.round(row.metres) }));
}

type Errors<K extends string> = Partial<Record<K, string>>;

const checkText = (value: string, required: string) => (!value.trim() ? required : value.length > DETERRENT_CFG.textMaxLength ? DETERRENT_MESSAGES.textTooLong : undefined);

function checkDate(value: string, latest: string): string | undefined {
  if (!value) return DETERRENT_MESSAGES.dateRequired;
  return value > latest ? DETERRENT_MESSAGES.dateInFuture : undefined;
}

/** Keeps only the fields that have a message. */
const withMessages = <K extends string>(errors: Record<K, string | undefined>) => Object.fromEntries(Object.entries(errors).filter(([, message]) => message)) as Errors<K>;

export function validateInspection(input: NewInspectionInput, inspections: RollerInspection[] = []): Errors<'rollerKey' | 'reason'> {
  return withMessages({
    rollerKey: !input.rollerKey ? DETERRENT_MESSAGES.rollerRequired : openInspection(inspections, input.rollerKey) ? DETERRENT_MESSAGES.openInspection : undefined,
    reason: checkText(input.reason, DETERRENT_MESSAGES.reasonRequired),
  });
}

/** Returning or rejecting an inspection needs a reason; confirming does not. */
export const validateDecision = (decision: InspectionDecision, note: string): string | undefined =>
  decision !== 'Confirmed' && !note.trim() ? DETERRENT_MESSAGES.noteRequired : note.length > DETERRENT_CFG.textMaxLength ? DETERRENT_MESSAGES.textTooLong : undefined;

/** A confirmed inspection has a day, today or later, and a team. */
export function validatePlan(plan: Partial<InspectionPlan> | undefined, today: string): Errors<'date' | 'team'> {
  return withMessages({
    date: !plan?.date ? DETERRENT_MESSAGES.planDateRequired : plan.date < today ? DETERRENT_MESSAGES.planDateInPast : undefined,
    team: plan?.team?.trim() ? undefined : DETERRENT_MESSAGES.teamRequired,
  });
}

export function validateResult(input: InspectionResultInput, today: string): Errors<'condition' | 'inspectedAt' | 'findings'> {
  return withMessages({
    condition: input.condition ? undefined : DETERRENT_MESSAGES.conditionRequired,
    inspectedAt: checkDate(input.inspectedAt, today),
    findings: checkText(input.findings, DETERRENT_MESSAGES.findingsRequired),
  });
}

export function validateObservation(input: NewObservationInput, now: string): Errors<'rollerKey' | 'sourceEventId' | 'observedAt' | 'animals' | 'status' | 'note' | 'minutes' | 'turnedBack' | 'damage'> {
  // An observation is made at the cable by a person, so no event has to lead to it and the note is optional.
  const check = input.phase !== undefined;
  return withMessages({
    rollerKey: input.rollerKey ? undefined : DETERRENT_MESSAGES.rollerRequired,
    sourceEventId: input.sourceEventId || input.fromField || check ? undefined : DETERRENT_MESSAGES.eventRequired,
    observedAt: checkDate(input.observedAt, now),
    animals: input.animals === null || !Number.isInteger(input.animals) || input.animals < 0 ? DETERRENT_MESSAGES.animalsRequired : undefined,
    status: input.status ? undefined : DETERRENT_MESSAGES.statusRequired,
    note: check && !input.note.trim() ? undefined : checkText(input.note, DETERRENT_MESSAGES.observedRequired),
    minutes: check && !input.minutes ? DETERRENT_MESSAGES.minutesRequired : undefined,
    turnedBack: input.turnedBack !== undefined && (!Number.isInteger(input.turnedBack) || input.turnedBack < 0) ? DETERRENT_MESSAGES.turnedBackRequired : undefined,
    damage: input.damage !== undefined && (!Number.isInteger(input.damage) || input.damage < 0) ? DETERRENT_MESSAGES.damageInvalid : undefined,
  });
}

/** Now in MYT as the value of a date and time field. */
export const localMinute = (now: Date) => new Date(now.getTime() + 8 * 3_600_000).toISOString().slice(0, 16);

/**
 * Success rate per cable span: the observations of the rollers on each span, counted the same way
 * as the page total. Spans with rollers but no observation are listed with no rate. Highest count first.
 */
export function successBySpan(observations: Pick<CrossingObservation, 'status' | 'phase' | 'rollerKey'>[], rows: Pick<RollerRow, 'key' | 'span' | 'cableCode' | 'cableId'>[]) {
  const spanOf = new Map(rows.map((row) => [row.key, `${row.cableId ?? row.cableCode}|${row.span}`]));
  const groups = new Map<string, { span: string; cableCode: string; cableId: string | null; rollers: number; observations: Pick<CrossingObservation, 'status' | 'phase'>[] }>();
  for (const row of rows) {
    const key = spanOf.get(row.key)!;
    const group = groups.get(key) ?? { span: row.span, cableCode: row.cableCode, cableId: row.cableId, rollers: 0, observations: [] };
    group.rollers += 1;
    groups.set(key, group);
  }
  for (const item of observations) {
    const key = spanOf.get(item.rollerKey);
    if (key) groups.get(key)!.observations.push(item);
  }
  return [...groups.entries()]
    .map(([key, group]) => ({ key, span: group.span, cableCode: group.cableCode, cableId: group.cableId, rollers: group.rollers, ...crossingSummary(group.observations) }))
    .sort((a, b) => b.total - a.total || a.span.localeCompare(b.span));
}
