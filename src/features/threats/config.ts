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
  summary: { id: 'summary', label: 'Summary', description: 'What needs attention now, and what the patterns show.', requires: 'analytics.view' },
  live: { id: 'live', label: 'Live camera', description: 'Cameras that watch for this threat, with their latest event.', requires: 'events.view' },
  events: { id: 'events', label: 'Camera and manual events', description: 'Every event of this threat, from cameras and from operators.', requires: 'events.view' },
  list: { id: 'list', label: 'Event list', description: 'Every event of this threat, from cameras and from people.', requires: 'events.view' },
  history: { id: 'history', label: 'History', description: 'Past incidents and peak hours.', requires: 'analytics.view' },
  hotspots: { id: 'hotspots', label: 'Hotspots', description: 'Places where animal events repeat.', requires: 'analytics.view' },
  predictive: { id: 'predictive', label: 'Predictive', description: 'How many fault tickets to expect, and where to look first.', requires: 'analytics.view' },
  inventory: { id: 'inventory', label: 'Rollers and cables', description: 'Every installed roller, the cable it protects and its condition.', requires: 'deterrent.view' },
  effectiveness: { id: 'effectiveness', label: 'Effectiveness', description: 'Animals crossing before and after each installation.', requires: 'deterrent.view' },
  design: { id: 'design', label: 'Design references', description: 'The protection designs used against animals and rodents, with their 3D models and specs.', requires: 'deterrent.view' },
  methods: { id: 'methods', label: 'Deterrent methods', description: 'The deterrents in place for this threat.', requires: 'deterrent.view' },
  requests: { id: 'requests', label: 'Requests', description: 'Roller installation requests, from the request to the completed installation.', requires: 'preventive.view' },
  workflow: { id: 'workflow', label: 'Workflow', description: 'Preventive work started from events, tracked from to do to done.', requires: 'preventive.view' },
};

/**
 * The structure of each threat page. Animal and rodent is grouped by the work of an operator: find the
 * pattern, check the events, act on it. Old addresses are mapped in `moved.ts`.
 * Theft and vandalism has events, deterrent methods and an event to workflow; the Construction
 * structure is not defined yet, so it shows its events and prediction.
 */
export const THREAT_STRUCTURE: Readonly<Record<ThreatId, readonly ThreatSectionDefinition[]>> = {
  animal: [
    { id: 'patterns', label: 'Patterns', pages: [PAGE.summary, PAGE.hotspots, PAGE.history, PAGE.predictive] },
    { id: 'events', label: 'Events', pages: [PAGE.list, PAGE.live] },
    { id: 'protection', label: 'Protection', pages: [PAGE.requests, PAGE.inventory, PAGE.effectiveness, PAGE.design] },
  ],
  theft: [
    { id: 'analysis', label: 'Analysis', pages: [{ ...PAGE.events, label: 'Events' }, PAGE.predictive] },
    { id: 'deterrent', label: 'Deterrent', pages: [PAGE.methods] },
    { id: 'preventive', label: 'Preventive', pages: [{ ...PAGE.workflow, label: 'Event to workflow', description: 'Preventive work started from an event, tracked from to do to done.', eventRequired: true }] },
  ],
  construction: [{ id: 'analysis', label: 'Analysis', pages: [{ ...PAGE.events, label: 'Events' }, PAGE.predictive] }],
};

const VIEW: ThreatFunction[] = ['events.view', 'analytics.view', 'deterrent.view', 'preventive.view', 'cases.view'];
const OPERATE: ThreatFunction[] = [...VIEW, 'events.manage', 'deterrent.observe', 'deterrent.schedule', 'preventive.approve', 'preventive.manage', 'cases.manage'];
const ALL: ThreatFunction[] = [...OPERATE, 'deterrent.manage', 'preventive.request', 'preventive.record'];

/**
 * Grants per role, by threat (`*` means every threat). The installation request steps follow the
 * staging flow: the field team requests, the operator approves and sets the date, the admin records
 * the installation. An operator can also request rollers for Animal and rodent, from an event (Dec
 * 2026); TM still has to confirm this against the roles in sysadmin. Field also shows the review
 * example: manage Animal and rodent work, only view Theft and vandalism events.
 */
export const THREAT_ROLE_GRANTS: Record<UserRole, Partial<Record<ThreatId | '*', readonly ThreatFunction[]>>> = {
  Admin: { '*': ALL },
  Operator: { '*': OPERATE, animal: ['preventive.request'] },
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
  noMethods: 'Deterrents such as sirens, lights or anti climb guards will be listed here once their records are defined.',
  noRequests: 'No installation requests yet.',
  noWorkflow: 'No preventive work yet. Start it from an event.',
  noRollers: 'No rollers are installed yet. They appear here once an installation is recorded.',
  noneAtSite: (what: string, site: string) => `No ${what} at ${site} yet. Change the site at the top of the page to see another site.`,
  noObservations: 'No crossing observations recorded yet.',
  noHotspots: 'No event has a location yet.',
  observedOnly: 'Observed data only.',
  predictionNotAvailable: 'Not available yet: the prediction data of this threat is not loaded. It will show here with the same figures as the other threats.',
} as const;
