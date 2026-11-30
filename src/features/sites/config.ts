/** Every Sites rule value and the exact user facing messages (Sites run, sections 2 and 5). */
export const SITE_CFG = {
  nameMinLength: 1,
  nameMaxLength: 80,
  latitudeMin: -90,
  latitudeMax: 90,
  longitudeMin: -180,
  longitudeMax: 180,
  coordinateDecimals: 5,
  groupingDistanceMin: 1,
  groupingDistanceMax: 10000,
  groupingDistanceDefault: 100,
  relatedWindowMin: 1,
  relatedWindowMax: 1440,
  relatedWindowDefault: 15,
  /** Roles that may see and change Sites. Add 'Operator' here to open it up. */
  siteRoles: ['Admin'] as readonly string[],
  simulatedLatencyMs: 150,
  slowNetworkLatencyMs: 2000,
} as const;

export const SITES_STORAGE_KEY = 'falcon.sites.v1';
export const SITES_SCHEMA_VERSION = 1;
export const UNASSIGNED_SITE_ID = 'site-unassigned';
/** The seeded site that already owns the mock poles, spans, devices and events. */
export const DEFAULT_SITE_ID = 'site-tpg';

export const SITE_MESSAGES = {
  nameEmpty: 'Enter a site name.',
  nameTooLong: `Site names can have up to ${SITE_CFG.nameMaxLength} characters.`,
  nameDuplicate: 'A site with this name already exists.',
  latitude: 'Enter a latitude between negative 90 and 90.',
  longitude: 'Enter a longitude between negative 180 and 180.',
  noLocation: 'Pick a location on the map or enter coordinates.',
  distance: `Enter a whole number from ${SITE_CFG.groupingDistanceMin} to ${SITE_CFG.groupingDistanceMax}.`,
  window: `Enter a whole number from ${SITE_CFG.relatedWindowMin} to ${SITE_CFG.relatedWindowMax}.`,
  createConflict: 'A site with this name was just created by someone else.',
  conflict: 'This site was changed by someone else. Reload to see the latest.',
  failure: 'Unable to save. Try again.',
  forbidden: 'You do not have permission to do this.',
  accessDenied: 'You do not have access to this page.',
  systemSite: 'System site. It cannot be changed.',
  unknownSite: 'This site no longer exists.',
  notAvailable: 'Not available yet',
} as const;
