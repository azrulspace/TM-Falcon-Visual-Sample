/**
 * Threat definitions and rule values (TFV 357). Every value here is a prototype assumption to
 * confirm with the PRD owner: detection groups per threat, device mapping and role grants.
 */
import type { ThreatDefinition, ThreatFunction, ThreatId, ThreatTab } from './types.ts';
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

export const THREAT_TABS: ReadonlyArray<{ id: ThreatTab; label: string; requires: ThreatFunction | null }> = [
  { id: 'analytics', label: 'Analytics', requires: 'analytics.view' },
  { id: 'configuration', label: 'Configuration', requires: null },
  { id: 'assets', label: 'Assets', requires: null },
  { id: 'devices', label: 'Devices', requires: 'devices.view' },
  { id: 'protections', label: 'Protections', requires: 'protections.view' },
  { id: 'events', label: 'Events', requires: 'events.view' },
  { id: 'cases', label: 'Cases', requires: 'cases.view' },
];

const VIEW: ThreatFunction[] = ['events.view', 'cases.view', 'devices.view', 'protections.view', 'analytics.view'];
const OPERATE: ThreatFunction[] = [...VIEW, 'events.manage', 'cases.manage'];
const ALL: ThreatFunction[] = [...OPERATE, 'devices.manage', 'protections.manage', 'threats.configure'];

/**
 * Grants per role, by threat (`*` means every threat). Field shows the example from the review:
 * manage Animal and rodent cases, but only view Theft and vandalism events.
 */
export const THREAT_ROLE_GRANTS: Record<UserRole, Partial<Record<ThreatId | '*', readonly ThreatFunction[]>>> = {
  Admin: { '*': ALL },
  Operator: { '*': OPERATE },
  System: { '*': VIEW },
  Viewer: { '*': VIEW },
  Field: {
    animal: ['events.view', 'cases.view', 'cases.manage', 'devices.view', 'protections.view', 'protections.manage', 'analytics.view'],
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
  tabLocked: (tab: string, threat: string) => `You do not have access to ${threat.toLowerCase()} ${tab.toLowerCase()}.`,
  configureForbidden: 'You do not have permission to change this threat’s configuration.',
  configureNotAvailable: 'Not available yet: the rules and parameters for this threat are to be decided.',
  rulesEmpty: 'Rules for this threat are not defined yet.',
  noProtections: 'No protection methods are recorded for this threat yet.',
  noDevices: 'No devices monitor this threat yet.',
  noAssets: 'No assets in the sites this threat monitors.',
  noEvents: 'No events for this threat yet.',
  noCases: 'No cases for this threat yet.',
  observedOnly: 'Observed data only. No forecasts or predictions.',
} as const;
