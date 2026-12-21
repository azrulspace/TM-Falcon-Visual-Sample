/**
 * Rule values and user facing text of Field Team mode. The Field screens use the wording of the
 * execution prompt (Dec 2026); the Admin pages keep their English wording.
 */
import type { SessionRole } from './types.ts';

export const FIELD_CFG = {
  sessionKey: 'falcon_session',
  queueKey: 'falcon_field_queue',
  inspectionKey: 'falcon.fieldInspections.v1',
  settingsKey: 'falcon.fieldSettings.v1',
  schemaVersion: 1,
  /** Inspection checklist. Staging has none yet: a proposal to confirm with the TM field team. */
  checklist: ['Roller fully installed', 'Cable not damaged', 'Pole upright and stable', 'No new animal traces'] as const,
  checklistMaxItems: 8,
  checklistItemMaxLength: 60,
  /** A forecast chance at or above this is a high risk zone; below it, a priority site. */
  highRiskChance: 0.4,
  /** How many forecast streets the AI assist shows. */
  insightCount: 3,
  /** Longest side of a stored photo, in pixels. */
  photoMaxSide: 1280,
  reasonMaxLength: 1000,
  noteMaxLength: 500,
  maxRollers: 50,
  maxLengthM: 5000,
  simulatedLatencyMs: 250,
  /** Where each role starts. */
  landing: { Admin: '/overview', Operator: '/overview', Field: '/field' } satisfies Record<SessionRole, string>,
} as const;

export const ROLE_OPTIONS: ReadonlyArray<{ role: SessionRole; label: string; description: string; isNew?: boolean }> = [
  { role: 'Admin', label: 'Admin', description: 'All menus, approvals and settings' },
  { role: 'Operator', label: 'Operator', description: 'Monitoring and request approval' },
  { role: 'Field', label: 'Field Team', description: 'Open the mobile PWA view', isNew: true },
];

export const ROLE_LABEL: Record<SessionRole, string> = { Admin: 'Admin', Operator: 'Operator', Field: 'Field Team' };

export const FIELD_MESSAGES = {
  switchForbidden: 'This account cannot switch role.',
  switchNote: 'While another mode is on, a banner at the top of the screen has a button back to Admin.',
  backToAdmin: 'Back to Admin',
  pendingSync: 'Waiting to sync',
  offline: 'Offline. Actions are saved and sent automatically when online.',
  photoRequired: 'Take an evidence photo.',
  photoType: 'The photo must be a JPG or PNG file.',
  locationRequired: 'Wait for GPS or choose the nearest pole.',
  threatRequired: 'Choose a threat type.',
  threatNotAllowed: 'Your role cannot report this threat.',
  levelRequired: 'Choose a risk level.',
  noteTooLong: 'A note can have up to 500 characters.',
  eventRequired: 'Choose the event that shows the need for protection.',
  spanRequired: 'Choose a cable span.',
  reasonRequired: 'Write why this place needs protection.',
  reasonTooLong: 'A reason can have up to 1000 characters.',
  itemsRequired: 'Mark every item Pass or Issue.',
  issuePhotoRequired: 'An Issue item needs a photo.',
  rollersRequired: 'Enter the number of rollers, 1 or more.',
  lengthRequired: 'Enter the protected length in metres.',
  photosRequired: 'Take a before and an after photo.',
  notAvailable: 'Not available yet: Field Team mode needs its service.',
  checklistEmpty: 'Every item needs text, and the checklist needs at least one item.',
  checklistTooMany: 'A checklist holds at most 8 items.',
  checklistItemTooLong: 'An item holds at most 60 characters.',
  checklistDuplicate: 'Each item can appear only once.',
  settingsForbidden: 'Only Admin can change Field Team settings.',
} as const;
