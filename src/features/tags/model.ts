import type { UserRole } from '../../lib/permissions.ts';

export const TAG_CONFIG = {
  maxNameLength: 80,
  maxTagsPerAsset: null as number | null,
  maxBulkAssets: null as number | null,
  requireApproval: false,
  allowRemoveDetected: true,
  allowDeleteInUse: false,
  defaultMatch: 'any' as const,
  riskLevels: ['Low', 'Medium', 'High'] as const,
};
export type RiskLevel = typeof TAG_CONFIG.riskLevels[number];
export interface Tag { id: string; name: string; source: 'Starting list' | 'User created' | 'Device detected'; status: 'Active' | 'Inactive' | 'Pending'; createdBy: string; createdAt: string }
export interface Assignment { tagId: string; source: 'Manual' | 'Device detected'; addedBy: string; addedAt: string; device?: string }
export interface Review { level: RiskLevel; reviewedAt: string; reviewer: string; acknowledged: true }
export interface Audit { id: string; time: string; actor: string; action: string; target: string; tagId?: string; tagName?: string; before?: string; after?: string; bulkActionId?: string; bulkAssets?: string[] }
export interface TagState { seededDetections?: boolean; tags: Tag[]; assignments: Record<string, Assignment[]>; reviews: Record<string, Review>; audit: Audit[] }
export const TAG_ROLE_CAPABILITIES: Record<UserRole, { canViewManagement: boolean; canManage: boolean; canEditAsset: boolean }> = {
  Admin: { canViewManagement: true, canManage: true, canEditAsset: true },
  Operator: { canViewManagement: false, canManage: false, canEditAsset: true },
  System: { canViewManagement: false, canManage: false, canEditAsset: false },
  Field: { canViewManagement: false, canManage: false, canEditAsset: false },
  Viewer: { canViewManagement: false, canManage: false, canEditAsset: false },
};
export const tagPermissions = (role: UserRole) => TAG_ROLE_CAPABILITIES[role];
export const normalizeTagName = (name: string) => name.trim().replace(/\s+/g, ' ');
export const findDuplicate = (tags: Tag[], name: string, except?: string) => tags.find(t => t.id !== except && t.name.toLocaleLowerCase() === normalizeTagName(name).toLocaleLowerCase());
export function validateTagName(tags: Tag[], name: string, except?: string): string | undefined {
  const normalized = normalizeTagName(name);
  if (!normalized) return 'Enter a tag name.';
  if (normalized.length > TAG_CONFIG.maxNameLength) return `Use ${TAG_CONFIG.maxNameLength} characters or fewer.`;
  if (findDuplicate(tags, normalized, except)) return 'A tag with this name already exists.';
}

export function matchesTags(assignments: Assignment[], selected: string[], mode: 'any' | 'all'): boolean {
  if (!selected.length) return true;
  const ids = new Set(assignments.map(item => item.tagId));
  return mode === 'all' ? selected.every(id => ids.has(id)) : selected.some(id => ids.has(id));
}

export function mergeImpact(assignments: Record<string, Assignment[]>, selected: string[]) {
  const ids = new Set(selected);
  let affected = 0;
  let duplicates = 0;
  for (const items of Object.values(assignments)) {
    const count = items.filter(item => ids.has(item.tagId)).length;
    if (count > 0) affected++;
    if (count > 1) duplicates++;
  }
  return { affected, duplicates, resultingCount: affected };
}

/** Contract for a future server adapter. No server endpoints are assumed by the UI. */
export interface TagAdapter {
  listTags(): Promise<Tag[]>;
  getAssetTags(assetId: string): Promise<Assignment[]>;
  getReview(assetId: string): Promise<Review | null>;
  getAudit(target: string): Promise<Audit[]>;
  createTag(name: string): Promise<Tag>;
  renameTag(id: string, name: string): Promise<void>;
  mergeTags(ids: string[], survivorId: string): Promise<void>;
  setTagStatus(id: string, status: 'Active' | 'Inactive'): Promise<void>;
  deleteTag(id: string): Promise<void>;
  approveTag(id: string): Promise<void>;
  rejectTag(id: string): Promise<void>;
  addTags(assetId: string, tagIds: string[]): Promise<void>;
  removeTags(assetId: string, tagIds: string[]): Promise<void>;
  saveReview(assetId: string, level: RiskLevel, acknowledged: true): Promise<Review>;
  previewBulk(assetIds: string[], tagIds: string[], operation: 'add' | 'remove'): Promise<BulkResult[]>;
  applyBulk(assetIds: string[], tagIds: string[], operation: 'add' | 'remove'): Promise<{ actionId: string; results: BulkResult[] }>;
}
export interface BulkResult { asset: string; status: 'changed' | 'already' | 'skipped' | 'failed'; reason: string }
