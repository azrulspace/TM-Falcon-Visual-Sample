/**
 * Role access of Field Team, as sysadmin lists it (21 Dec 2026): 12 of 34 permissions. The field app
 * shows a function only when its permission is granted here, and leaves it out otherwise. Pure.
 */
export interface AccessItem {
  id: string;
  label: string;
  granted: boolean;
}

export interface AccessGroup {
  name: string;
  items: readonly AccessItem[];
}

const yes = <T extends string>(id: T, label: string) => ({ id, label, granted: true }) as const;
const no = <T extends string>(id: T, label: string) => ({ id, label, granted: false }) as const;

export const FIELD_ACCESS = [
  {
    name: 'Event inbox',
    items: [
      yes('events.view', 'View events and supporting evidence'),
      no('events.acknowledge', 'Acknowledge an event after reviewing it'),
      no('events.dismiss', 'Dismiss an acknowledged event that needs no field action'),
      no('events.tag', 'Add and remove tags on an event'),
      yes('events.create', 'Create an event for an incident that people reported'),
    ],
  },
  { name: 'Risk', items: [no('risk.view', 'View risk assessments')] },
  {
    name: 'Assets',
    items: [
      yes('assets.view', 'View assets and their sites'),
      no('assets.manage', 'Create, edit and soft-delete assets'),
      no('assets.deleted', 'View deleted assets'),
      no('assets.history', 'View asset and cable history'),
      no('assets.import', 'Import assets and cables from shapefiles'),
    ],
  },
  {
    name: 'Passive protection',
    items: [
      yes('protection.request', 'Request passive protection near an event'),
      no('protection.approve', 'Approve, return or reject protection requests'),
      yes('protection.record', 'Record the installation of an approved protection request'),
      yes('inspection.request', 'Request an inspection of a passive protection'),
      yes('inspection.schedule', 'Schedule, return or reject inspection requests'),
      yes('inspection.record', 'Record the result of a scheduled inspection'),
      yes('observation.add', 'Add observations of a passive protection'),
    ],
  },
  {
    name: 'Devices',
    items: [
      yes('devices.view', 'View devices'),
      yes('devices.health', 'View device health and connectivity'),
      no('devices.history', 'View device history, deployments and configuration versions'),
      no('devices.manage', 'Create, edit and soft-delete devices, and manage their configuration'),
      no('devices.place', 'Place and relocate devices'),
      no('devices.deleted', 'View deleted devices'),
      no('devices.live', 'Watch live camera video'),
    ],
  },
  { name: 'Asset and Device Maps', items: [yes('map.view', 'View the asset and device map')] },
  {
    name: 'Sites',
    items: [no('sites.view', 'View sites and what each one holds'), no('sites.manage', 'Create, edit and delete sites'), no('sites.grouping', 'Set the event grouping distance of a site')],
  },
  {
    name: 'Administration',
    items: [
      no('admin.users', 'View users and assign their roles'),
      no('admin.roles', 'Create, edit and delete roles'),
      no('admin.grant', 'Grant or revoke any permission'),
      no('admin.security', 'Manage integration credentials and security settings'),
      no('admin.audit', 'View security and access audit'),
    ],
  },
] as const satisfies readonly AccessGroup[];

export type FieldPermission = (typeof FIELD_ACCESS)[number]['items'][number]['id'];

const GRANTED: ReadonlySet<string> = new Set(FIELD_ACCESS.flatMap((group) => group.items.filter((item) => item.granted).map((item) => item.id)));

/** Whether the Field Team role holds a permission. */
export const fieldCan = (permission: FieldPermission) => GRANTED.has(permission);

/** The groups the role can use, with only what it can do in each. */
export const grantedAccess = () =>
  FIELD_ACCESS.map((group) => ({ name: group.name as string, items: (group.items as readonly AccessItem[]).filter((item) => item.granted) })).filter((group) => group.items.length > 0);
