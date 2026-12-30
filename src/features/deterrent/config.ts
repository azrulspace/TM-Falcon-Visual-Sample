import type { ObservationStatus } from './types.ts';

/** Rule values and messages of the roller records, as staging words them. */
export const DETERRENT_CFG = {
  storageKey: 'falcon.deterrent.v1',
  schemaVersion: 4,
  textMaxLength: 1000,
  imageMaxBytes: 10 * 1024 * 1024,
  videoMaxBytes: 100 * 1024 * 1024,
  simulatedLatencyMs: 250,
  /** Other protection inside this distance shows on the place card. */
  nearbyMetres: 50,
  conditions: ['Good', 'Broken', 'Under repair'] as const,
} as const;

/** Reason of the inspection that is written when an installation is recorded. */
export const INSTALLED_REASON = 'Installed in good condition';

export const OBSERVATION_LABELS: Record<ObservationStatus, string> = {
  under_observation: 'No result yet',
  successful: 'Working',
  unsuccessful: 'Not working',
};

export const DETERRENT_MESSAGES = {
  forbidden: 'Your role cannot record roller inspections or observations.',
  notAvailable: 'Not available yet: roller records cannot be saved.',
  rollerRequired: 'Choose the roller.',
  reasonRequired: 'Write why it needs an inspection.',
  textTooLong: `Use up to ${DETERRENT_CFG.textMaxLength} characters.`,
  openInspection: 'This roller already has an open inspection request.',
  wrongStatus: 'Someone already moved this inspection to another step. Reload to see it.',
  noteRequired: 'Write the reason for this decision.',
  planDateRequired: 'Choose the inspection date.',
  planDateInPast: 'The inspection date cannot be in the past.',
  teamRequired: 'Choose the field team.',
  conditionRequired: 'Choose the condition.',
  findingsRequired: 'Write what the inspection found.',
  dateRequired: 'Choose the date.',
  dateInFuture: 'The date cannot be in the future.',
  animalsRequired: 'Enter how many animals got across, 0 or more.',
  turnedBackRequired: 'Enter how many animals turned back, 0 or more.',
  eventRequired: 'Choose the event you saw.',
  statusRequired: 'Choose whether the protection works.',
  minutesRequired: 'Choose how long you watched.',
  damageInvalid: 'Enter a whole number, 0 or more.',
  observedRequired: 'Write what you saw.',
  imageInvalid: 'Choose a JPEG or PNG image, up to 10 MB.',
  videoInvalid: 'Choose an MP4 or MOV video, up to 100 MB.',
  rollerNotFound: 'This roller does not exist or was deleted.',
} as const;
