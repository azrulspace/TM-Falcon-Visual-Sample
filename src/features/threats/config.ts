/**
 * Threat definitions and rule values (TFV 357). Every value here is a prototype assumption to
 * confirm with the PRD owner: detection groups per threat, device mapping and role grants.
 */
import type { ThreatDefinition, ThreatFunction, ThreatId, ThreatPageDefinition, ThreatSectionDefinition } from './types.ts';
import type { UserRole } from '../../lib/permissions.ts';

export const THREATS: readonly ThreatDefinition[] = [
  {
    id: 'animal',
    name: 'Animal and rodent',
    description: 'Monkeys, birds and rodents on poles and cables, and the rollers that keep them off.',
    detectionGroups: ['Animal'],
    protections: ['Rollers'],
  },
  {
    id: 'construction',
    name: 'Construction',
    description: 'Machinery and vehicles working close to the cable route.',
    detectionGroups: ['Machinery', 'Vehicle'],
    protections: [],
  },
  {
    id: 'theft',
    name: 'Theft and vandalism',
    description: 'People and vehicles at poles and cables outside planned work.',
    detectionGroups: ['Person', 'Vehicle'],
    protections: [],
  },
];

export const THREAT_IDS: readonly ThreatId[] = THREATS.map((threat) => threat.id);

/**
 * The fixed event tag of each threat (TFV 333 starting list). A camera event takes its threat from
 * its device; a manual event, which has no device, takes it from its first tag (TFV 358).
 */
export const THREAT_TAG_IDS: Readonly<Record<ThreatId, string>> = {
  animal: 'tag_monkey',
  construction: 'tag_construction',
  theft: 'tag_theft',
};

/** Objects per detector group, as the device Detection tab lists them. */
export const DETECTION_GROUP_OBJECTS: Readonly<Record<string, readonly string[]>> = {
  Animal: ['monkey', 'bird', 'cat', 'dog', 'squirrel', 'rat', 'snake'],
  Person: ['person'],
  'Foreign object': ['kite', 'balloon', 'plastic sheet', 'bird nest'],
  Machinery: ['crane', 'excavator', 'boom lift'],
  Vehicle: ['truck'],
  Vegetation: ['tree branch'],
};

/** Detector object groups that no threat watches yet (open question for the PRD owner). */
export const UNASSIGNED_DETECTION_GROUPS = ['Foreign object', 'Vegetation'] as const;

const PAGE: Record<string, ThreatPageDefinition> = {
  live: { id: 'live', label: 'Live camera', description: 'Cameras that watch for this threat, with their latest event.', requires: 'events.view' },
  events: { id: 'events', label: 'Camera and manual events', description: 'Every event of this threat, from cameras and from operators.', requires: 'events.view' },
  history: { id: 'history', label: 'History and patterns', description: 'Past incidents, peak hours and predictions once a model is connected.', requires: 'analytics.view' },
  behaviour: { id: 'behaviour', label: 'Behaviour', description: 'What the animals were doing, how many were seen and whether they touched the cable.', requires: 'analytics.view' },
  hotspots: { id: 'hotspots', label: 'Hotspots', description: 'Places where animal events repeat.', requires: 'analytics.view' },
  inventory: { id: 'inventory', label: 'Roller inventory', description: 'Every installed roller and its latest inspected condition.', requires: 'deterrent.view' },
  installations: { id: 'installations', label: 'Installation records', description: 'Rollers installed on the cables, with their installation details.', requires: 'deterrent.view' },
  cables: { id: 'cables', label: 'Protected cables', description: 'Cable spans that carry rollers, and what is still planned on them.', requires: 'deterrent.view' },
  effectiveness: { id: 'effectiveness', label: 'Effectiveness', description: 'Crossing attempts observed at rollers.', requires: 'deterrent.view' },
  design: { id: 'design', label: 'Design references', description: 'Roller design documents and 3D design files.', requires: 'deterrent.view' },
  methods: { id: 'methods', label: 'Deterrent methods', description: 'The deterrents in place for this threat.', requires: 'deterrent.view' },
  requests: { id: 'requests', label: 'Installation requests', description: 'Roller installation requests, from the field team request to the completed installation.', requires: 'preventive.view' },
  schedule: { id: 'schedule', label: 'Schedule', description: 'Installation dates, and approved requests that still need one.', requires: 'preventive.view' },
  workflow: { id: 'workflow', label: 'Workflow', description: 'Preventive work started from events, tracked from to do to done.', requires: 'preventive.view' },
  actions: { id: 'actions', label: 'Action history', description: 'Every preventive step taken, newest first.', requires: 'preventive.view' },
};

/**
 * The structure of each threat page (developer meeting, Dec 2026). Animal and rodent has the full
 * structure with 14 pages; Theft and vandalism has events, deterrent methods and an event to
 * workflow; the Construction structure is not defined yet, so it shows its events only. Design
 * references list the 3D files only; there is no 3D viewer.
 */
export const THREAT_STRUCTURE: Readonly<Record<ThreatId, readonly ThreatSectionDefinition[]>> = {
  animal: [
    { id: 'analysis', label: 'Analysis', description: 'Understand monkey activity and behaviour.', pages: [PAGE.live, { ...PAGE.events, label: 'Events' }, PAGE.history, PAGE.behaviour, PAGE.hotspots] },
    { id: 'deterrent', label: 'Deterrent', description: 'Manage physical protection and evaluate its effectiveness.', pages: [PAGE.inventory, PAGE.installations, PAGE.cables, PAGE.effectiveness, PAGE.design] },
    {
      id: 'preventive',
      label: 'Preventive',
      description: 'Coordinate actions to prevent animal related fibre damage.',
      pages: [PAGE.requests, PAGE.schedule, { ...PAGE.workflow, label: 'Inspections and maintenance', description: 'Site inspections, roller maintenance and replacement, tracked from to do to done.' }, PAGE.actions],
    },
  ],
  theft: [
    { id: 'analysis', label: 'Analysis', pages: [{ ...PAGE.events, label: 'Events' }] },
    { id: 'deterrent', label: 'Deterrent', pages: [PAGE.methods] },
    { id: 'preventive', label: 'Preventive', pages: [{ ...PAGE.workflow, label: 'Event to workflow', description: 'Preventive work started from an event, tracked from to do to done.', eventRequired: true }] },
  ],
  construction: [{ id: 'analysis', label: 'Analysis', pages: [{ ...PAGE.events, label: 'Events' }] }],
};

const VIEW: ThreatFunction[] = ['events.view', 'analytics.view', 'deterrent.view', 'preventive.view', 'cases.view'];
const OPERATE: ThreatFunction[] = [...VIEW, 'events.manage', 'deterrent.observe', 'preventive.approve', 'preventive.manage', 'cases.manage'];
const ALL: ThreatFunction[] = [...OPERATE, 'deterrent.manage', 'preventive.request', 'preventive.record'];

/**
 * Grants per role, by threat (`*` means every threat). The installation request steps follow the
 * agreed flow: the field team requests, the operator approves and schedules, the admin records the
 * installation. Field also shows the review example: manage Animal and rodent work, only view
 * Theft and vandalism events.
 */
export const THREAT_ROLE_GRANTS: Record<UserRole, Partial<Record<ThreatId | '*', readonly ThreatFunction[]>>> = {
  Admin: { '*': ALL },
  Operator: { '*': OPERATE },
  System: { '*': VIEW },
  Viewer: { '*': VIEW },
  Field: {
    animal: ['events.view', 'analytics.view', 'deterrent.view', 'deterrent.observe', 'preventive.view', 'preventive.request', 'preventive.manage', 'cases.view', 'cases.manage'],
    theft: ['events.view'],
  },
};

/**
 * Device to threat (exactly one threat per device). Devices not listed fall back to
 * `fallbackThreatOf` in rules.ts. New devices pick their threat at registration.
 */
export const DEVICE_THREATS: Readonly<Record<string, ThreatId>> = {
  'DEV-001': 'theft',
  'DEV-007': 'theft',
  'DEV-008': 'theft',
  'DEV-011': 'theft',
  'DEV-015': 'theft',
  GS6306382: 'theft',
  'DEV-002': 'animal',
  'DEV-004': 'animal',
  'DEV-006': 'animal',
  'DEV-009': 'animal',
  GV0032063: 'animal',
  'DEV-003': 'construction',
  'DEV-005': 'construction',
  'DEV-010': 'construction',
  'DEV-012': 'construction',
  'DEV-013': 'construction',
  'DEV-014': 'construction',
};

/** Seed devices used per threat when the event seed places an activity on a camera. */
export const SEED_DEVICES_BY_THREAT: Readonly<Record<ThreatId, readonly string[]>> = {
  theft: ['DEV-001'],
  animal: ['DEV-002', 'DEV-006', 'DEV-004'],
  construction: ['DEV-003', 'DEV-005'],
};

/** Exact user facing messages. */
export const THREAT_MESSAGES = {
  noAccess: 'You do not have access to this threat.',
  pageLocked: (page: string, threat: string) => `You do not have access to ${page.toLowerCase()} of ${threat.toLowerCase()}.`,
  notDefined: 'Not defined for this threat yet.',
  noEvents: 'No events for this threat yet.',
  noCameras: 'No cameras watch for this threat yet.',
  noInstallations: 'No rollers are recorded on the cables yet.',
  noMethods: 'Deterrents such as sirens, lights or anti climb guards will be listed here once their records are defined.',
  noRequests: 'No installation requests yet.',
  noWorkflow: 'No preventive work yet. Start it from an event.',
  noRollers: 'No rollers are installed yet. They appear here once an installation is recorded.',
  noObservations: 'No crossing observations yet.',
  noHotspots: 'No event has a location yet.',
  observedOnly: 'Observed data only.',
  predictionNotAvailable: 'Not available yet: no prediction model is connected. Predictions will show here once the data analysis defines them.',
} as const;
