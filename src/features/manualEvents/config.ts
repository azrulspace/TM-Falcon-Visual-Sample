/**
 * Rule values for creating a manual event (TFV 358). Each value is from the story; the roles
 * follow events.tag (Admin and Operator), as the story decides.
 */
import { TAG_CFG } from '../tags/config.ts';

export const MANUAL_EVENT_CFG = {
  /** events.create_manual: the same roles as events.tag. */
  createRoles: TAG_CFG.tagEventRoles,
  /** Field reports from the field app: the field team reports what it sees on site. */
  fieldReportRoles: ['Admin', 'Operator', 'Field'] as readonly string[],
  fieldReportLabel: 'Field report',
  photoTypes: ['image/jpeg', 'image/png'] as readonly string[],
  photoMaxBytes: 10 * 1024 * 1024,
  videoTypes: ['video/mp4'] as readonly string[],
  /** A phone records MOV on iOS, so a field report also takes it. */
  fieldVideoTypes: ['video/mp4', 'video/quicktime'] as readonly string[],
  videoMaxBytes: 100 * 1024 * 1024,
  descriptionMaxLength: 500,
  /** The activity text shown in the inbox is the first part of the description. */
  typeMaxLength: 100,
  /** Fixed values of the vendor style columns for a manual event (technical analysis, point 4). */
  detectionLabel: 'Manual report',
  storageKey: 'falcon.manualEvents.v1',
  schemaVersion: 1,
  simulatedLatencyMs: 300,
} as const;

/** Exact user facing messages. */
export const MANUAL_EVENT_MESSAGES = {
  forbidden: 'You do not have permission to create events.',
  notAvailable: 'Not available yet: manual events need the events service.',
  siteRequired: 'Choose a site.',
  locationRequired: 'Click the map to place the event.',
  locationInvalid: 'This point is not a valid location.',
  tagsRequired: 'Choose at least one tag.',
  happenedRequired: 'Enter when it happened.',
  reportedRequired: 'Enter when it was reported.',
  timeInFuture: 'This time is in the future.',
  reportedBeforeHappened: 'The time it was reported cannot be before the time it happened.',
  levelRequired: 'Choose a risk level.',
  descriptionTooLong: `A description can have up to ${MANUAL_EVENT_CFG.descriptionMaxLength} characters.`,
  photoType: 'The photo must be a JPG or PNG file.',
  photoSize: 'The photo can be up to 10 MB.',
  videoType: 'The video must be an MP4 file.',
  fieldVideoType: 'The video must be an MP4 or MOV file.',
  evidenceRequired: 'Add a photo or a video.',
  videoSize: 'The video can be up to 100 MB.',
  duplicateTitle: 'Possible duplicate',
} as const;
