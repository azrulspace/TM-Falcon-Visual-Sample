/**
 * Pure rules for manual events (TFV 358): permission, validation, the duplicate check and the
 * event built from a record. No React, testable. The local adapter repeats the permission and
 * validation checks on save, the way the server would (FR 16).
 */
import { getCapturedInstant } from '../../lib/dateTime.ts';
import { haversineDistanceMeters } from '../../lib/geo.ts';
import type { UserRole } from '../../lib/permissions.ts';
import type { FalconEvent } from '../../data/events.ts';
import { threatOfTag } from '../threats/rules.ts';
import { MANUAL_EVENT_CFG, MANUAL_EVENT_MESSAGES } from './config.ts';
import type { EvidenceFile, ManualEventField, ManualEventInput, ManualEventRecord } from './types.ts';

/** events.create_manual (Admin and Operator by default). */
export const canCreateManualEvent = (role: UserRole) => MANUAL_EVENT_CFG.createRoles.includes(role);

/** A Field report is a manual event sent from the field app; the field team may send one. */
export const canCreateFieldReport = (role: UserRole) => MANUAL_EVENT_CFG.fieldReportRoles.includes(role);

/** The file error of one evidence file, or undefined when it is fine (FR 18). */
export function evidenceError(kind: 'photo' | 'video', file: Pick<EvidenceFile, 'type' | 'size'> | null, fieldReport = false): string | undefined {
  if (!file) return undefined;
  if (kind === 'photo') {
    if (!MANUAL_EVENT_CFG.photoTypes.includes(file.type)) return MANUAL_EVENT_MESSAGES.photoType;
    if (file.size > MANUAL_EVENT_CFG.photoMaxBytes) return MANUAL_EVENT_MESSAGES.photoSize;
    return undefined;
  }
  if (!(fieldReport ? MANUAL_EVENT_CFG.fieldVideoTypes : MANUAL_EVENT_CFG.videoTypes).includes(file.type)) return fieldReport ? MANUAL_EVENT_MESSAGES.fieldVideoType : MANUAL_EVENT_MESSAGES.videoType;
  if (file.size > MANUAL_EVENT_CFG.videoMaxBytes) return MANUAL_EVENT_MESSAGES.videoSize;
  return undefined;
}

/** A point is valid when it is a finite latitude and longitude in range (assertPoint). */
export function isValidPoint(lat: number | null, lng: number | null): boolean {
  return lat !== null && lng !== null && Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
}

/**
 * Field errors that block save (FR 7, AC 4, AC 7, AC 22, AC 23). Required: site, location, tags,
 * both times and the risk level. Reported cannot be before happened; neither can be in the future.
 */
export function validateManualEvent(input: ManualEventInput, now: Date, knownTagIds?: readonly string[]): Partial<Record<ManualEventField, string>> {
  const errors: Partial<Record<ManualEventField, string>> = {};
  if (!input.siteId) errors.siteId = MANUAL_EVENT_MESSAGES.siteRequired;
  if (input.lat === null || input.lng === null) errors.location = MANUAL_EVENT_MESSAGES.locationRequired;
  else if (!isValidPoint(input.lat, input.lng)) errors.location = MANUAL_EVENT_MESSAGES.locationInvalid;
  const tags = input.tagIds.filter((id) => !knownTagIds || knownTagIds.includes(id));
  if (!tags.length) errors.tagIds = MANUAL_EVENT_MESSAGES.tagsRequired;
  const happened = input.happenedAt ? new Date(input.happenedAt) : null;
  const reported = input.reportedAt ? new Date(input.reportedAt) : null;
  if (!happened || Number.isNaN(happened.getTime())) errors.happenedAt = MANUAL_EVENT_MESSAGES.happenedRequired;
  else if (happened.getTime() > now.getTime()) errors.happenedAt = MANUAL_EVENT_MESSAGES.timeInFuture;
  if (!reported || Number.isNaN(reported.getTime())) errors.reportedAt = MANUAL_EVENT_MESSAGES.reportedRequired;
  else if (reported.getTime() > now.getTime()) errors.reportedAt = MANUAL_EVENT_MESSAGES.timeInFuture;
  else if (happened && !errors.happenedAt && reported.getTime() < happened.getTime()) errors.reportedAt = MANUAL_EVENT_MESSAGES.reportedBeforeHappened;
  if (input.description.length > MANUAL_EVENT_CFG.descriptionMaxLength) errors.description = MANUAL_EVENT_MESSAGES.descriptionTooLong;
  if (!input.level) errors.level = MANUAL_EVENT_MESSAGES.levelRequired;
  // A field report always carries evidence: a photo, a video, or both.
  const fieldReport = input.reportSource === 'field_report';
  const photo = fieldReport && !input.photo && !input.video ? MANUAL_EVENT_MESSAGES.evidenceRequired : evidenceError('photo', input.photo);
  if (photo) errors.photo = photo;
  const video = evidenceError('video', input.video, fieldReport);
  if (video) errors.video = video;
  return errors;
}

/**
 * Other events (camera or manual) within the site's grouping distance of the point and within its
 * related events window of the time it happened (FR 15, AC 14). Same rule as Related events.
 */
export function findPossibleDuplicates(
  events: Pick<FalconEvent, 'id' | 'captured' | 'location' | 'siteId'>[],
  input: Pick<ManualEventInput, 'siteId' | 'lat' | 'lng' | 'happenedAt'>,
  site: { groupingDistanceM: number; relatedWindowMin: number },
  now: Date,
): Array<{ id: string; distanceM: number; minutesApart: number }> {
  if (input.lat === null || input.lng === null || !input.happenedAt) return [];
  const happened = new Date(input.happenedAt).getTime();
  if (Number.isNaN(happened)) return [];
  const found: Array<{ id: string; distanceM: number; minutesApart: number }> = [];
  for (const event of events) {
    if (!event.location) continue;
    const distanceM = haversineDistanceMeters({ lat: input.lat, lng: input.lng }, event.location);
    if (distanceM > site.groupingDistanceM) continue;
    const at = getCapturedInstant(event.captured, now)?.date.getTime();
    if (at === undefined) continue;
    const minutesApart = Math.abs(at - happened) / 60_000;
    if (minutesApart <= site.relatedWindowMin) found.push({ id: event.id, distanceM: Math.round(distanceM), minutesApart: Math.round(minutesApart) });
  }
  return found.sort((a, b) => a.minutesApart - b.minutesApart || a.distanceM - b.distanceM);
}

/** The next event sequence after every event already loaded, so ids never clash. */
export function nextEventSeq(events: Pick<FalconEvent, 'id'>[]): number {
  return events.reduce((max, event) => Math.max(max, Number(event.id.replace(/\D/g, '')) || 0), 0) + 1;
}

/** The activity text of the inbox: the first 100 characters of the description, or a fixed label. */
export function manualActivityText(description: string): string {
  return description.trim().slice(0, MANUAL_EVENT_CFG.typeMaxLength).trim() || MANUAL_EVENT_CFG.detectionLabel;
}

/**
 * The event shown everywhere for a manual record (FR 8, FR 9). Same shape as a camera event:
 * origin manual, source Manual, no device, no AI assessment, and the chosen level as its level.
 */
export function buildManualEvent(record: ManualEventRecord): FalconEvent {
  const level = record.level.toLowerCase() as 'low' | 'medium' | 'high';
  return {
    id: record.id,
    uuid: record.uuid,
    seq: record.seq,
    siteId: record.siteId,
    origin: 'manual',
    captured: record.happenedAt,
    receivedAt: record.reportedAt,
    ingestedAt: record.createdAt,
    observedAt: null,
    // The first line of a field report is what the person wrote; the line after it is added by the app.
    type: manualActivityText(record.reportSource === 'field_report' ? record.description.split('\n')[0] : record.description),
    description: record.description,
    device: null,
    asset: '',
    priority: record.level,
    riskLevel: level,
    ai: null,
    attributes: {},
    threatId: record.tagIds.map(threatOfTag).find(Boolean) ?? undefined,
    state: 'New',
    status: 'New',
    caseId: null,
    source: record.reportSource === 'field_report' ? 'Field report' : 'Manual',
    ruleCode: '',
    vendorCode: '',
    observed: 'Not supplied',
    detection: record.reportSource === 'field_report' ? MANUAL_EVENT_CFG.fieldReportLabel : MANUAL_EVENT_CFG.detectionLabel,
    assignee: null,
    slaMinutes: 30,
    unacknowledgedDuration: '',
    overSla: false,
    snapshots: record.photo?.url ? [record.photo.url] : [],
    manualEvidence: { photo: record.photo, video: record.video },
    rawJson: {},
    createdBy: record.createdBy,
    createdAt: record.createdAt,
    timeline: [
      {
        id: `t-created-${record.id}`,
        icon: 'received',
        text: record.reportSource === 'field_report' ? `Created from the field app${record.createdAsRole ? ` as ${record.createdAsRole}` : ''}` : 'Created manually',
        actor: record.createdBy,
        time: record.createdAt,
      },
    ],
    location: { lat: record.lat, lng: record.lng, coordinatesText: `${record.lat.toFixed(6)}, ${record.lng.toFixed(6)}` },
  };
}
