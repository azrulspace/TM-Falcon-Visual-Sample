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
export type RiskLevel = (typeof TAG_CONFIG.riskLevels)[number];
export interface Tag {
  id: string;
  name: string;
  type?: string;
  source: 'Starting list' | 'User created' | 'Device detected';
  status: 'Active' | 'Inactive' | 'Pending';
  createdBy: string;
  createdAt: string;
}
export interface Assignment {
  tagId: string;
  source: 'Manual' | 'Device detected';
  addedBy: string;
  addedAt: string;
  device?: string;
  lastDetectedAt?: string;
}
export interface Review {
  level: RiskLevel;
  reviewedAt: string;
  reviewer: string;
  acknowledged: true;
}
export interface Audit {
  id: string;
  time: string;
  actor: string;
  action: string;
  target: string;
  tagId?: string;
  tagName?: string;
  before?: string;
  after?: string;
  bulkActionId?: string;
  bulkAssets?: string[];
}
export interface TagState {
  seededDetections?: boolean;
  tags: Tag[];
  assignments: Record<string, Assignment[]>;
  reviews: Record<string, Review>;
  audit: Audit[];
}
export const TAG_ROLE_CAPABILITIES: Record<
  UserRole,
  { canViewManagement: boolean; canManage: boolean; canEditAsset: boolean }
> = {
  Admin: { canViewManagement: true, canManage: true, canEditAsset: true },
  Operator: { canViewManagement: false, canManage: false, canEditAsset: true },
  System: { canViewManagement: false, canManage: false, canEditAsset: false },
  Field: { canViewManagement: false, canManage: false, canEditAsset: false },
  Viewer: { canViewManagement: false, canManage: false, canEditAsset: false },
};
export const tagPermissions = (role: UserRole) => TAG_ROLE_CAPABILITIES[role];
export const normalizeTagName = (name: string) =>
  name.trim().replace(/\s+/g, ' ');
export const findDuplicate = (tags: Tag[], name: string, except?: string) =>
  tags.find(
    (t) =>
      t.id !== except &&
      t.name.toLocaleLowerCase() === normalizeTagName(name).toLocaleLowerCase(),
  );
export function validateTagName(
  tags: Tag[],
  name: string,
  except?: string,
): string | undefined {
  const normalized = normalizeTagName(name);
  if (!normalized) return 'Enter a tag name.';
  if (normalized.length > TAG_CONFIG.maxNameLength)
    return `Use ${TAG_CONFIG.maxNameLength} characters or fewer.`;
  if (findDuplicate(tags, normalized, except))
    return 'A tag with this name already exists.';
}

export function matchesTags(
  assignments: Assignment[],
  selected: string[],
  mode: 'any' | 'all',
): boolean {
  if (!selected.length) return true;
  const ids = new Set(assignments.map((item) => item.tagId));
  return mode === 'all'
    ? selected.every((id) => ids.has(id))
    : selected.some((id) => ids.has(id));
}

export function mergeImpact(
  assignments: Record<string, Assignment[]>,
  selected: string[],
) {
  const ids = new Set(selected);
  let affected = 0;
  let duplicates = 0;
  for (const items of Object.values(assignments)) {
    const count = items.filter((item) => ids.has(item.tagId)).length;
    if (count > 0) affected++;
    if (count > 1) duplicates++;
  }
  return { affected, duplicates, resultingCount: affected };
}

export function historicalTagName(state: TagState, event: Audit) {
  if (!event.tagName) return '';
  const current = state.tags.find((tag) => tag.id === event.tagId);
  if (current && current.name !== event.tagName)
    return event.tagName + ', now ' + current.name;
  if (!current) {
    const merged = state.audit.find(
      (entry) =>
        entry.target === 'tag' &&
        entry.action === 'Merged' &&
        entry.tagId === event.tagId,
    );
    if (merged) return event.tagName + ' merged into ' + merged.after;
  }
  return event.tagName;
}

export interface TagQuery {
  search?: string;
  source?: Tag['source'];
  status?: Tag['status'];
  type?: string;
  sort?: 'name' | 'source' | 'status' | 'assets';
  descending?: boolean;
  page?: number;
  pageSize?: number;
}
export interface TagAdapter {
  listTags(query?: TagQuery): {
    items: (Tag & { assetCount: number })[];
    total: number;
  };
  getAssetTags(asset: string): Assignment[];
  getReview(asset: string): Review | undefined;
  getAudit(target: string): Audit[];
  create(name: string, actor: string, freeText?: boolean): Tag;
  rename(id: string, name: string, actor: string): void;
  merge(ids: string[], survivor: string, actor: string): void;
  status(id: string, actor: string): void;
  approve(id: string, actor: string, approved: boolean): void;
  removeDefinition(id: string, actor: string): void;
  add(asset: string, ids: string[], actor: string): void;
  remove(asset: string, id: string, actor: string): void;
  restore(asset: string, assignment: Assignment, actor: string): void;
  review(
    asset: string,
    level: RiskLevel,
    actor: string,
    acknowledged: boolean,
  ): void;
  bulk(
    assets: string[],
    ids: string[],
    operation: 'add' | 'remove',
    actor: string,
    previewOnly?: boolean,
  ): BulkResult[];
  seedDetections(assets: string[]): void;
}
export interface BulkResult {
  asset: string;
  status: 'changed' | 'already' | 'skipped' | 'failed';
  reason: string;
}
