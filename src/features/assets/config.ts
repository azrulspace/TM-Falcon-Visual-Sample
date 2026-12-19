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
  /** Roles that may add the protection of a recorded installation: the editors and the field team. */
  installRoles: ['Admin', 'Operator', 'Field'] as readonly string[],
  categoryNameMaxLength: 40,
  /** Lowest contrast of a custom colour against the dark card surface before a warning shows. */
  colourMinContrast: 3,
  stateCodeMaxLength: 10,
  stateNameMaxLength: 60,
  importMaxFiles: 10,
  importMaxTotalBytes: 200 * 1024 * 1024,
  /** Roles that may change Categories, Feature states and Import. */
  adminRoles: ['Admin'] as readonly string[],
} as const;

/** Preset colour keys and icon keys. A category may also hold a custom hex colour. */
export const CATEGORY_COLOURS = ['purple', 'blue', 'teal', 'aqua', 'orange', 'amber', 'slate', 'green', 'red'] as const;
export const CATEGORY_ICON_KEYS = ['server', 'archive', 'circleDot', 'cable', 'gitMerge', 'route', 'cylinder', 'box', 'antenna', 'shield', 'mapPin'] as const;
export const CATEGORY_ORDER = ['RT', 'FDC', 'FDP', 'FCBL', 'FDCBL', 'JNT', 'TRUNK', 'ROL'] as const;
/** Passive protection sits on distribution cables only. */
export const PROTECTION_CABLE_CODE = 'FDCBL';
export const PROTECTION_TYPE_CODES = ['ROL'] as const;
/** Feature states the NEPS data load relies on. They cannot be deleted. */
export const NEPS_STATE_CODES: readonly string[] = ['ASB', 'UC', 'MOD', 'PAD', 'PPF'];

export const ASSETS_STORAGE_KEY = 'falcon.assets.v1';
export const ASSETS_SCHEMA_VERSION = 2;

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
  noSpan: 'Pick a span on the map.',
  wrongSpan: 'Pick a Distribution Cable (FDCBL) span.',
  noLength: 'Enter a length.',
  longLength: 'Length cannot be longer than the span.',
  badDate: 'Enter a valid date.',
  protectionNotFound: 'Protection not found',
  categoryName: 'Enter a name.',
  categoryNameTooLong: `Category names can have up to ${ASSET_CFG.categoryNameMaxLength} characters.`,
  nameUsed: 'This name is already used.',
  badColour: 'Enter a colour like #2F6FED.',
  faintColour: 'This colour is hard to see on the dark background.',
  stateCodeTooLong: `Codes can have up to ${ASSET_CFG.stateCodeMaxLength} characters.`,
  stateNameTooLong: `Names can have up to ${ASSET_CFG.stateNameMaxLength} characters.`,
  stateOrder: 'Enter a whole number of 1 or more.',
  nepsState: 'Used by the NEPS data load.',
  zipOnly: 'Only .zip files are accepted.',
  tooManyZips: `You can upload up to ${ASSET_CFG.importMaxFiles} zips.`,
  zipsTooLarge: 'The total size is over 200 MB.',
  oneShapefile: 'Each zip must hold one shapefile.',
  importFailed: 'The import failed. Nothing was written.',
  importNotFound: 'Import not found',
  noImportSite: 'Choose a site for every site code.',
} as const;
