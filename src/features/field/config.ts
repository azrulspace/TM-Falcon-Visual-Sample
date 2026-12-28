/**
 * Rule values and user facing text of Field Team mode. Flow and wording follow
 * `docs/field-team/field_team_architecture.md`.
 */
import type { SessionRole } from './types.ts';

/** Sample field teams of the prototype, the same names the preventive workflow seed uses. */
export const FIELD_TEAMS = ['Field Team Alpha', 'Field Team Beta'] as const;

export const FIELD_CFG = {
  sessionKey: 'falcon_session',
  queueKey: 'falcon_field_queue',
  inspectionKey: 'falcon.fieldInspections.v1',
  settingsKey: 'falcon.fieldSettings.v1',
  blockedKey: 'falcon.fieldBlocked.v1',
  schemaVersion: 1,
  /** Inspection checklist, "name: what good looks like". Staging has none yet: a proposal to confirm with the TM field team. */
  checklist: ['Roller: fixed tight, nothing broken', 'Cable: no bites, cuts or bare wire', 'Pole: upright and stable', 'Animals: no nest, droppings or animals'] as const,
  checklistMaxItems: 8,
  checklistItemMaxLength: 60,
  /** A forecast chance at or above this is a high risk area; below it, a medium one. */
  highRiskChance: 0.4,
  /** How many forecast streets show as AI risk areas. */
  insightCount: 3,
  /** A point further than this from the site is not on the site. */
  siteReachM: 5_000,
  /** A cable further than this from a place is not the cable of that place. */
  cableReachM: 500,
  /** Events within this distance show as near a risk area. */
  nearAreaM: 300,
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

/** The picture every staging camera event shares. It shows a car park, not the place of a job. */
export const SHARED_SNAPSHOT = '/evt-0440-kt001.jpg';
/** The sample photo of an animal event, the same one the other pages of the prototype use. */
export const SAMPLE_EVENT_PHOTO = '/monkey-fiber.jpg';

/** The level a risk area shows. The enum keeps the names of the stored requests. */
export const AREA_LEVEL_LABEL = { high_risk_zone: 'High risk', priority_site: 'Medium risk' } as const;

/** What to look for in a risk area. A proposal to confirm with the TM field team. */
export const AREA_CHECKS = ['Bitten, bare or hanging cable', 'Nests, droppings or animals on the cable', 'Branches that touch the cable', 'Rollers that moved, broke or are missing'] as const;

/** Common reasons to ask for a roller, so nobody has to type them on site. */
export const REASON_IDEAS = ['Animals cross on this cable', 'The cable has bite marks', 'Damage came back after a repair'] as const;

export const FIELD_MESSAGES = {
  switchForbidden: 'This account cannot switch role.',
  switchNote: 'While another mode is on, a banner at the top of the screen has a button back to Admin.',
  backToAdmin: 'Back to Admin',
  pendingSync: 'Waiting to sync',
  offline: 'Offline. Actions are saved and sent automatically when online.',
  evidenceRequired: 'Add a photo or a video.',
  photoType: 'The photo must be a JPG or PNG file.',
  photoUnreadable: 'The photo could not be read. Take it again.',
  locationRequired: 'Set the place on the map, or choose a pole.',
  threatRequired: 'Choose a threat type.',
  threatNotAllowed: 'Your role cannot report this threat.',
  levelRequired: 'Choose how serious it is.',
  noteTooLong: 'A note can have up to 500 characters.',
  eventRequired: 'Choose the event near the place.',
  spanRequired: 'Choose the cable.',
  reasonRequired: 'Write why this place needs protection.',
  reasonTooLong: 'A reason can have up to 1000 characters.',
  itemsRequired: 'Answer every check with OK or Issue.',
  issuePhotoRequired: 'An Issue item needs a photo.',
  rollersRequired: 'Enter the number of rollers, 1 or more.',
  lengthRequired: 'Enter how many metres the rollers cover.',
  photosRequired: 'Take a before and an after photo.',
  blockedReasonRequired: 'Choose why the job cannot be done.',
  blockedNoteRequired: 'Write a few words, so the Operator knows what to change.',
  notAvailable: 'Not available yet: Field Team mode needs its service.',
  checklistEmpty: 'Every item needs text, and the checklist needs at least one item.',
  checklistTooMany: 'A checklist holds at most 8 items.',
  checklistItemTooLong: 'An item holds at most 60 characters.',
  checklistDuplicate: 'Each item can appear only once.',
  settingsForbidden: 'Only Admin can change Field Team settings.',
} as const;
