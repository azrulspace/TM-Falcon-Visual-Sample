/** Every Assets rule value and the exact user facing messages (assets files A1 and A2). */
export const ASSET_CFG = {
  codeMaxLength: 40,
  nameMaxLength: 80,
  noteMaxLength: 500,
  coordinateDecimals: 6,
  pageSize: 25,
  simulatedLatencyMs: 150,
  slowNetworkLatencyMs: 2000,
  /** Roles that may add, edit, delete and restore assets, cables and passive protection. */
  editorRoles: ['Admin', 'Operator'] as readonly string[],
  /** Roles that may change Categories, Feature states and Import. */
  adminRoles: ['Admin'] as readonly string[],
} as const;

export const ASSETS_STORAGE_KEY = 'falcon.assets.v1';
export const ASSETS_SCHEMA_VERSION = 1;

export const ASSET_CATEGORY_CODES = ['RT', 'FDC', 'FDP'] as const;
export const CABLE_CATEGORY_CODES = ['FCBL', 'FDCBL', 'JNT', 'TRUNK'] as const;
/** Value used by filters and selects for records without a feature state. */
export const NO_STATE = 'none';

export const ASSET_MESSAGES = {
  codeEmpty: 'Enter a code.',
  codeTooLong: `Codes can have up to ${ASSET_CFG.codeMaxLength} characters.`,
  codeDuplicate: 'This code already exists.',
  nameEmpty: 'Enter a name.',
  nameTooLong: `Names can have up to ${ASSET_CFG.nameMaxLength} characters.`,
  noteTooLong: `Notes can have up to ${ASSET_CFG.noteMaxLength} characters.`,
  noLocation: 'Pick a location on the map or enter coordinates.',
  ownParent: 'An asset cannot be its own parent.',
  parentSite: 'The parent must be an asset on the same site.',
  noSite: 'Choose a site.',
  noCategory: 'Choose a category.',
  noFeatureState: 'This feature state no longer exists.',
  conflict: 'This record was changed by someone else. Reload to see the latest.',
  failure: 'Unable to save. Try again.',
  forbidden: 'You do not have permission to do this.',
  loadFailure: 'Unable to load assets. Try again.',
  assetNotFound: 'Asset not found',
  cableNotFound: 'Cable not found',
  unknownSite: 'This site no longer exists.',
  notAvailable: 'Not available yet',
} as const;
