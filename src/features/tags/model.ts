/**
 * Compatibility entry point. Pages written before the shared contract import from here.
 * New code imports from config, rules, types, store and hooks directly.
 */
export { TAG_CFG, TAG_CONFIG, TAG_MESSAGES, type RiskLevel } from './config';
export {
  TAG_ROLE_CAPABILITIES,
  tagPermissions,
  normalizeTagName,
  findDuplicate,
  validateTagName,
  matchesTags,
  describeTag,
  describeAudit,
  mergeImpact,
} from './rules';
export type { Tag, AssetTagLink as Assignment, RiskReview as Review, AuditEntry as Audit, TagsDocument as TagState } from './types';
