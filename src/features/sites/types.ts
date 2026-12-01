/** Site register entities and the SitesApi interface (Sites run, section 4). */
import type { UserRole } from '../../lib/permissions.ts';
import type { SiteCheckResult } from './siteChecks.ts';

export interface SiteStats {
  devices: number;
  assets: number;
  cables: number;
}

export interface Site {
  id: string;
  name: string;
  /** Trimmed, single spaced, lower case name used for uniqueness. */
  nameKey: string;
  lat: number;
  lng: number;
  isSystem: boolean;
  groupingDistanceM: number;
  relatedWindowMin: number;
  createdAt: string;
  updatedAt: string;
  /** Counts held by the register. Moving a record between sites changes both sides by one. */
  baselineStats: SiteStats;
}

export type SiteAuditAction = 'site.created' | 'site.updated' | 'site.deleted' | 'site.grouping.updated';

export interface SiteAudit {
  id: string;
  at: string;
  actor: string;
  action: SiteAuditAction;
  siteId: string;
  before?: string;
  after?: string;
}

export type SiteRecordKind = 'device' | 'asset' | 'cable';

export interface SitesDocument {
  schemaVersion: number;
  revision: number;
  lastWriteAt: string;
  sites: Site[];
  /** Newest first. */
  audit: SiteAudit[];
  /** Records moved in Prototype tools: "kind:recordId" to site id. */
  recordSites: Record<string, string>;
}

export interface SiteInput {
  name: string;
  lat: number;
  lng: number;
}

export interface SiteUsage extends SiteStats {
  events: number;
  /** Events of the site with at least one tag. */
  taggedEvents: number;
}

export interface MoveRecordInput {
  kind: SiteRecordKind;
  fromSiteId: string;
  toSiteId: string;
  /** A mock record to move. Without it only the counts move. */
  recordId?: string;
}

export type SiteFailureKind = 'none' | 'fail' | 'conflict' | 'slow';

export type SiteErrorCode = 'validation' | 'duplicate' | 'in_use' | 'conflict' | 'forbidden' | 'not_found' | 'failure';

export interface SitesApi {
  listSites(): Site[];
  getSite(id: string): Site | undefined;
  createSite(input: SiteInput): Promise<Site>;
  updateSite(id: string, input: SiteInput): Promise<Site>;
  updateGrouping(id: string, distanceM: number, windowMin: number): Promise<Site>;
  deleteSite(id: string): Promise<void>;
  getSiteUsage(id: string): SiteUsage;
  listSiteAudit(id: string): SiteAudit[];
  subscribe(listener: () => void): () => void;
  getSnapshot(): SitesDocument;
  readonly available: boolean;

  // Prototype only
  simulateRead(): Promise<void>;
  setRole(role: UserRole, actorName: string): void;
  resetToSeed(): void;
  injectFailure(kind: SiteFailureKind): void;
  addEmptyDemoSite(): Promise<Site>;
  moveRecord(input: MoveRecordInput): Promise<void>;
  runSiteChecks(): Promise<SiteCheckResult[]>;
}
