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

const PAGE: Record<string, ThreatPageDefinition> = {
  live: { id: 'live', label: 'Live camera', description: 'What the cameras for this threat see now, with the latest event of each camera.', requires: 'events.view' },
  events: { id: 'events', label: 'Camera and manual events', description: 'Everything the cameras detected or a person reported for this threat.', requires: 'events.view' },
  history: { id: 'history', label: 'History and patterns', description: 'When and where faults happened, and what they have in common.', requires: 'analytics.view' },
  hotspots: { id: 'hotspots', label: 'Hotspots', description: 'Places where animal events repeat.', requires: 'analytics.view' },
  predictive: { id: 'predictive', label: 'Predictive', description: 'How many faults to expect, and which places to check first.', requires: 'analytics.view' },
  inventory: { id: 'inventory', label: 'Rollers and cables', description: 'A roller is a plastic tube around a cable. It turns when an animal steps on it, which makes the cable hard to walk on. This page lists every installed roller and its condition.', requires: 'deterrent.view' },
  effectiveness: { id: 'effectiveness', label: 'Effectiveness', description: 'Shows if the rollers work, by counting the animals that cross a cable before and after the rollers go on.', requires: 'deterrent.view' },
  design: { id: 'design', label: 'Design references', description: 'How the rollers are made and installed: 3D models, sizes, files to download and a step by step guide.', requires: 'deterrent.view' },
  methods: { id: 'methods', label: 'Deterrent methods', description: 'The deterrents in place for this threat.', requires: 'deterrent.view' },
  requests: { id: 'requests', label: 'Installation requests', description: 'Requests to put rollers on a cable. The field team asks, an Operator approves and sets the date, then the installation is recorded.', requires: 'preventive.view' },
  schedule: { id: 'schedule', label: 'Schedule', description: 'Installation dates of the approved requests.', requires: 'preventive.view' },
  workflow: { id: 'workflow', label: 'Workflow', description: 'Preventive work started from events, followed until it is done.', requires: 'preventive.view' },
};

/**
 * The structure of each threat page. Animal and rodent follows staging (17 Dec 2026), with Predictive added;
 * Theft and vandalism has events, deterrent methods and an event to workflow; the Construction
 * structure is not defined yet, so it shows its events and prediction.
 */
export const THREAT_STRUCTURE: Readonly<Record<ThreatId, readonly ThreatSectionDefinition[]>> = {
  animal: [
    { id: 'analysis', label: 'Analysis', description: 'See where and when animals cause faults.', pages: [PAGE.history, PAGE.hotspots, PAGE.predictive, { ...PAGE.events, label: 'Events' }, PAGE.live] },
    { id: 'deterrent', label: 'Deterrent', description: 'Check the rollers on the cables and see if they work.', pages: [PAGE.inventory, PAGE.effectiveness, PAGE.design] },
    {
      id: 'preventive',
      label: 'Preventive',
      description: 'Plan and record new roller installations.',
      pages: [PAGE.requests, PAGE.schedule],
    },
  ],
  theft: [
    { id: 'analysis', label: 'Analysis', pages: [{ ...PAGE.events, label: 'Events' }, PAGE.predictive] },
    { id: 'deterrent', label: 'Deterrent', pages: [PAGE.methods] },
    { id: 'preventive', label: 'Preventive', pages: [{ ...PAGE.workflow, label: 'Event to workflow', description: 'Preventive work started from an event, followed until it is done.', eventRequired: true }] },
  ],
  construction: [{ id: 'analysis', label: 'Analysis', pages: [{ ...PAGE.events, label: 'Events' }, PAGE.predictive] }],
};

const VIEW: ThreatFunction[] = ['events.view', 'analytics.view', 'deterrent.view', 'preventive.view', 'cases.view'];
const OPERATE: ThreatFunction[] = [...VIEW, 'events.manage', 'deterrent.observe', 'deterrent.schedule', 'preventive.approve', 'preventive.manage', 'cases.manage'];
const ALL: ThreatFunction[] = [...OPERATE, 'deterrent.manage', 'preventive.request', 'preventive.record'];

/**
 * Grants per role, by threat (`*` means every threat). The installation request steps follow the
 * staging flow: the field team requests, the operator approves and sets the date, the admin records
 * the installation. Field also shows the review example: manage Animal and rodent work, only view
 * Theft and vandalism events.
 */
export const THREAT_ROLE_GRANTS: Record<UserRole, Partial<Record<ThreatId | '*', readonly ThreatFunction[]>>> = {
  Admin: { '*': ALL },
  Operator: { '*': OPERATE },
  System: { '*': VIEW },
  Viewer: { '*': VIEW },
  Field: {
    animal: ['events.view', 'analytics.view', 'deterrent.view', 'deterrent.observe', 'deterrent.schedule', 'preventive.view', 'preventive.request', 'preventive.record', 'preventive.manage', 'cases.view', 'cases.manage'],
    theft: ['events.view'],
  },
};

/**
 * Device to threat (exactly one threat per device). Devices not listed fall back to
 * `fallbackThreatOf` in rules.ts. New devices pick their threat at registration.
 */
export const DEVICE_THREATS: Readonly<Record<string, ThreatId>> = {
  'DEV-001': 'animal',
  GS6306385: 'theft',
  GS6306423: 'theft',
  'DEV-007': 'theft',
  'DEV-008': 'theft',
  'DEV-011': 'theft',
  'DEV-015': 'theft',
  GS6306382: 'theft',
  'DEV-002': 'theft',
  'DEV-004': 'theft',
  'DEV-006': 'theft',
  'DEV-009': 'theft',
  GV0032063: 'theft',
  'DEV-003': 'construction',
  'DEV-005': 'construction',
  'DEV-010': 'construction',
  'DEV-012': 'construction',
  'DEV-013': 'construction',
  'DEV-014': 'construction',
};

/**
 * Cameras that watched another threat before. An event keeps the threat it was captured under, so
 * the older events of these cameras stay under the earlier threat.
 */
export const EARLIER_DEVICE_THREATS: Readonly<Record<string, ThreatId>> = {
  'DEV-001': 'theft',
};

/** Seed devices used per threat when the event seed places an activity on a camera. */
export const SEED_DEVICES_BY_THREAT: Readonly<Record<ThreatId, readonly string[]>> = {
  theft: ['DEV-001'],
  animal: ['DEV-001'],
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
  noMethods: 'Deterrents such as sirens, lights and anti climb guards will be listed here.',
  noRequests: 'No installation requests yet.',
  noWorkflow: 'No preventive work yet. Start it from an event.',
  noRollers: 'No rollers are installed yet. They appear here once an installation is recorded.',
  noObservations: 'No checks recorded yet.',
  noHotspots: 'No event has a location yet.',
  observedOnly: 'Observed data only.',
  predictionNotAvailable: 'Not available yet: there is no prediction data for this threat.',
} as const;
