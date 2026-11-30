/**
 * Every rule value for tags lives here (shared contract, section 3.6).
 * Components and the adapter read these values. Never repeat a number in a component.
 * Each value is a prototype assumption to confirm with the PRD owner.
 */
export const TAG_CFG = {
  nameMinLength: 1,
  nameMaxLength: 40,
  maxTagsPerEvent: 20,
  suggestionLimit: 8,
  maxTagsPerAsset: 20,
  maxBulkAssets: 100,
  approvalRequiredForNewFreeTextTags: false,
  allowDeleteTagInUse: false,
  allowRemoveDeviceDetectedTag: true,
  reAddDeviceTagAfterRemoval: true,
  detectionCanCreateNewTags: false,
  assetFilterMatchDefault: 'any' as 'any' | 'all',
  riskLevels: ['Low', 'Medium', 'High'] as const,
  /** Places a tag can be used. Pickers, filters and Tag Management are built from this list. */
  tagScopes: ['Asset', 'Event'] as const,
  tagManagementRoles: ['Admin'] as readonly string[],
  eventInboxTagScanCap: 1000,
  simulatedLatencyMs: 150,
  /** Latency used when Prototype tools turn on "slow network". */
  slowNetworkLatencyMs: 2000,
  /** Maximum length of the optional note on a risk review. */
  riskNoteMaxLength: 300,
  /** Page size used by the Tag Management tables, matching other list pages. */
  pageSizeOptions: [10, 25, 50, 100] as const,
  defaultPageSize: 25,
} as const;

export type RiskLevel = (typeof TAG_CFG.riskLevels)[number];

/** Storage key and schema version of the single JSON document (section 3.2). */
export const TAGS_STORAGE_KEY = 'falcon.tags.v1';
export const TAGS_SCHEMA_VERSION = 3;

export type TagPlace = (typeof TAG_CFG.tagScopes)[number];

/** Words for each place. A new place is added to `tagScopes` and here. */
export const TAG_SCOPE_WORDS: Record<TagPlace, { label: string; one: string; many: string }> = {
  Asset: { label: 'Assets', one: 'asset', many: 'assets' },
  Event: { label: 'Events', one: 'event', many: 'events' },
};

/** Exact user facing messages from the run files. Components import them from here. */
export const TAG_MESSAGES = {
  nameEmpty: 'Enter a tag name.',
  nameTooLong: `Tag names can have up to ${TAG_CFG.nameMaxLength} characters.`,
  nameDuplicate: 'A tag with this name already exists.',
  scopeEmpty: 'Choose at least one place.',
  scopeHelp: 'Choose where this tag can be used. You can change this later.',
  assetLimit: `An asset can have up to ${TAG_CFG.maxTagsPerAsset} tags.`,
  eventLimit: `An event can have up to ${TAG_CFG.maxTagsPerEvent} tags.`,
  bulkLimit: `You can change up to ${TAG_CFG.maxBulkAssets} assets at a time. Narrow your selection.`,
  deactivated: 'This tag is deactivated',
  tagConflict: 'This tag was changed by someone else. Reload to see the latest.',
  eventConflict: 'This event was changed by someone else. Reload to see the latest.',
  failure: 'Unable to save. Try again.',
  forbidden: 'You do not have permission to do this.',
  accessDenied: 'You do not have access to this page.',
  unknownUrlTags: 'Some tags in this link no longer exist.',
  prototypeChip: 'Prototype: saved in this browser',
  notAvailable: 'Not available yet',
  riskSafety: 'Risk level is set by a person. Tags do not change it.',
  eventRiskSafety: 'Tags do not change the risk level.',
} as const;

/** Backwards compatible alias used by pages written before the shared contract. */
export const TAG_CONFIG = {
  ...TAG_CFG,
  defaultMatch: TAG_CFG.assetFilterMatchDefault,
  maxNameLength: TAG_CFG.nameMaxLength,
  requireApproval: TAG_CFG.approvalRequiredForNewFreeTextTags,
  allowRemoveDetected: TAG_CFG.allowRemoveDeviceDetectedTag,
  allowDeleteInUse: TAG_CFG.allowDeleteTagInUse,
} as const;
