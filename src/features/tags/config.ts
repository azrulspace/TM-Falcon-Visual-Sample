/**
 * Every rule value for tags lives here. Tags exist for events only (TFV 333, TFV 334).
 * Components and the adapter read these values. Never repeat a number in a component.
 * Each value is a prototype assumption to confirm with the PRD owner.
 */
export const TAG_CFG = {
  nameMinLength: 1,
  nameMaxLength: 40,
  maxTagsPerEvent: 20,
  suggestionLimit: 8,
  /** Open question of TFV 334: "block" refuses a tag in use, "remove" takes it off every event and deletes it. */
  deleteInUseBehavior: 'block' as 'block' | 'remove',
  tagManagementRoles: ['Admin', 'Operator'] as readonly string[],
  tagEventRoles: ['Admin', 'Operator'] as readonly string[],
  /** Roles that may set the existing threat tag on the Field report they create, and nothing else. */
  reportTagRoles: ['Admin', 'Operator', 'Field'] as readonly string[],
  eventInboxTagScanCap: 1000,
  simulatedLatencyMs: 150,
  /** Things that can carry tags. Only events in this phase. */
  taggableKinds: ['Event'] as const,
  /** Latency used when Prototype tools turn on "slow network". */
  slowNetworkLatencyMs: 2000,
  /** Page size used by the Tag Management tables, matching other list pages. */
  pageSizeOptions: [10, 25, 50, 100] as const,
  defaultPageSize: 25,
} as const;

/** Storage key and schema version of the single JSON document. */
export const TAGS_STORAGE_KEY = 'falcon.tags.v2';
export const TAGS_SCHEMA_VERSION = 3;

/** Exact user facing messages from the stories. Components import them from here. */
export const TAG_MESSAGES = {
  nameEmpty: 'Enter a tag name.',
  nameTooLong: `Tag names can have up to ${TAG_CFG.nameMaxLength} characters.`,
  nameDuplicate: 'A tag with this name already exists.',
  eventLimit: `An event can have up to ${TAG_CFG.maxTagsPerEvent} tags.`,
  deactivated: 'This tag is deactivated',
  tagConflict: 'This tag was changed by someone else. Reload to see the latest.',
  eventConflict: 'This event was changed by someone else. Reload to see the latest.',
  failure: 'Unable to save. Try again.',
  forbidden: 'You do not have permission to do this.',
  accessDenied: 'You do not have access to this page.',
  unknownUrlTags: 'Some tags in this link no longer exist.',
  prototypeChip: 'Prototype: saved in this browser',
  notAvailable: 'Not available yet',
  eventRiskSafety: 'Tags do not change the risk level.',
  migrated: 'Data migrated to version 3',
} as const;
