/** Asset register entities and the AssetsApi interface (assets files A1 and A2). */
import type { UserRole } from '../../lib/permissions.ts';

export type CategoryKind = 'Asset' | 'Cable' | 'Passive protection';

export interface Category {
  code: string;
  kind: CategoryKind;
  name: string;
  /** Palette key, mapped to the category colour tokens. */
  colour: string;
  /** Icon key from the category icon list. */
  icon: string;
}

export interface FeatureState {
  code: string;
  name: string;
  order: number;
}

export interface Asset {
  id: string;
  code: string;
  name: string;
  categoryCode: string;
  siteId: string;
  parentId: string | null;
  featureStateCode: string | null;
  lat: number;
  lng: number;
  note: string;
  updatedAt: string;
  deleted: boolean;
}

export interface Cable {
  id: string;
  code: string;
  name: string;
  categoryCode: string;
  className: string | null;
  siteId: string;
  featureStateCode: string | null;
  sourceId: string;
  note: string;
  updatedAt: string;
  deleted: boolean;
  /** Short span name such as FD6, for distribution cables. */
  spanLabel: string | null;
  /** Fixed span length where the data gives one. Otherwise it follows the generated line. */
  lengthM: number | null;
  /** Site the line was drawn on. Moving the record never moves the line. */
  homeSiteId: string;
}

export interface PassiveProtection {
  id: string;
  code: string;
  typeCode: string;
  siteId: string;
  cableId: string;
  spanLabel: string;
  lengthM: number;
  /** Calendar date, year month day. */
  installedAt: string;
  lat: number;
  lng: number;
  note: string;
  updatedAt: string;
  deleted: boolean;
}

export type ImportStatus = 'Completed' | 'Cancelled' | 'Failed';

export interface RejectedRow {
  file: string;
  row: number;
  code: string;
  reason: string;
}

export interface ImportJob {
  id: string;
  at: string;
  userName: string;
  fileNames: string[];
  status: ImportStatus;
  added: number;
  updated: number;
  unchanged: number;
  rejected: number;
  rejectedRows: RejectedRow[];
}

export type AuditEntity = 'asset' | 'cable' | 'protection' | 'category' | 'featureState' | 'import';

export type AuditAction = 'created' | 'updated' | 'state_changed' | 'moved' | 'deleted' | 'restored' | 'imported';

export interface AssetAudit {
  id: string;
  at: string;
  actor: string;
  action: AuditAction;
  entityType: AuditEntity;
  entityId: string;
  /** Field label to value, before the change. */
  before?: Record<string, string>;
  after?: Record<string, string>;
}

export interface AssetsDocument {
  schemaVersion: number;
  revision: number;
  lastWriteAt: string;
  /** Created and edited records only. The generated base data is never stored. */
  assets: Record<string, Asset>;
  cables: Record<string, Cable>;
  protections: PassiveProtection[];
  categories: Category[];
  featureStates: FeatureState[];
  imports: ImportJob[];
  /** Newest first. */
  audit: AssetAudit[];
}

/** The base data merged with the stored changes. Identity changes on every write. */
export interface AssetsSnapshot {
  revision: number;
  /** Sorted by code. Includes soft deleted records. */
  assets: Asset[];
  cables: Cable[];
  assetById: Map<string, Asset>;
  cableById: Map<string, Cable>;
  protections: PassiveProtection[];
  categories: Category[];
  /** Sorted by order. */
  featureStates: FeatureState[];
  imports: ImportJob[];
  audit: AssetAudit[];
}

export interface AssetInput {
  code: string;
  name: string;
  categoryCode: string;
  siteId: string;
  parentId: string | null;
  featureStateCode: string | null;
  lat: number | null;
  lng: number | null;
  note: string;
}

/** The shape of a cable never changes: only these fields can be edited. */
export interface CableInput {
  className: string | null;
  siteId: string;
  featureStateCode: string | null;
  note: string;
}

export type AssetFailureKind = 'none' | 'fail' | 'conflict' | 'slow';

export type AssetErrorCode = 'validation' | 'duplicate' | 'in_use' | 'conflict' | 'forbidden' | 'not_found' | 'failure';

export interface AssetsApi {
  readonly available: boolean;
  subscribe(listener: () => void): () => void;
  getSnapshot(): AssetsSnapshot;

  createAsset(input: AssetInput): Promise<Asset>;
  updateAsset(id: string, input: AssetInput): Promise<Asset>;
  deleteAsset(id: string): Promise<void>;
  restoreAsset(id: string): Promise<Asset>;

  updateCable(id: string, input: CableInput): Promise<Cable>;
  deleteCable(id: string): Promise<void>;
  restoreCable(id: string): Promise<Cable>;

  // Prototype only
  simulateRead(): Promise<void>;
  setRole(role: UserRole, actorName: string): void;
  resetToSeed(): void;
  injectFailure(kind: AssetFailureKind): void;
}
