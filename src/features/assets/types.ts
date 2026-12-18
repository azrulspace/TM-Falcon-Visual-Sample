/** Asset register entities and the AssetsApi interface (assets files A1 and A2). */
import type { UserRole } from '../../lib/permissions.ts';

export type CategoryKind = 'Asset' | 'Cable' | 'Passive protection';

export interface Category {
  code: string;
  kind: CategoryKind;
  name: string;
  /** A preset palette key (follows the theme) or a custom six digit hex colour. */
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
  /** The drawn line as longitude and latitude pairs, for the cables whose route is known. */
  path?: Array<[lng: number, lat: number]>;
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
  /** When and by whom the record was added. */
  addedAt?: string;
  addedBy?: string;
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
  /** Counts per file. Older jobs only carry totals. */
  files?: ImportFileResult[];
}

export interface ImportFileResult {
  name: string;
  /** Category code the file holds, from its name. */
  layer: string;
  added: number;
  updated: number;
  unchanged: number;
  rejected: number;
}

export interface ImportPlan {
  fileNames: string[];
  /** Site code in the file names, mapped to the chosen site id. */
  sites: Record<string, string>;
}

export interface ProtectionInput {
  typeCode: string;
  siteId: string;
  cableId: string;
  lat: number;
  lng: number;
  lengthM: number | null;
  /** Calendar date, year month day. */
  installedAt: string;
  note: string;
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

  createProtection(input: ProtectionInput): Promise<PassiveProtection>;
  updateProtection(id: string, input: ProtectionInput): Promise<PassiveProtection>;
  deleteProtection(id: string): Promise<void>;
  restoreProtection(id: string): Promise<PassiveProtection>;

  saveCategory(code: string, change: Pick<Category, 'name' | 'colour' | 'icon'>): Promise<Category>;
  /** Creates a feature state, or changes the one with `existingCode`. The code never changes. */
  saveFeatureState(state: FeatureState, existingCode?: string): Promise<FeatureState>;
  deleteFeatureState(code: string): Promise<void>;

  runImport(plan: ImportPlan): Promise<ImportJob>;
  cancelImport(fileNames: string[]): Promise<ImportJob>;

  // Prototype only
  simulateRead(): Promise<void>;
  setRole(role: UserRole, actorName: string): void;
  resetToSeed(): void;
  injectFailure(kind: AssetFailureKind): void;
}
