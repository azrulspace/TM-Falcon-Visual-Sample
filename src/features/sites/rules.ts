/** Pure Sites rules: validation, sorting, counts text, URL ids, event grouping and related events. */
import { SITE_CFG, SITE_MESSAGES } from './config.ts';
import { haversineDistanceMeters } from '../../lib/geo.ts';
import type { UserRole } from '../../lib/permissions.ts';
import type { Site, SiteAuditAction, SiteErrorCode, SiteRecordKind, SiteStats, SitesDocument } from './types.ts';

/** The records of one site. Without a site there are none, so a removed site never shows the records of another. */
export const ofSite = <T extends { siteId?: string | null }>(records: readonly T[], siteId: string | undefined): T[] => (siteId ? records.filter((record) => record.siteId === siteId) : []);

export class SitesError extends Error {
  readonly code: SiteErrorCode;
  constructor(code: SiteErrorCode, message: string) {
    super(message);
    this.name = 'SitesError';
    this.code = code;
  }
}

export function isSitesError(error: unknown): error is SitesError {
  return error instanceof Error && error.name === 'SitesError';
}

export function toSiteSaveError(error: unknown) {
  const message = error instanceof Error && error.message ? error.message : SITE_MESSAGES.failure;
  return { message, conflict: isSitesError(error) && error.code === 'conflict' };
}

export function canManageSites(role: UserRole): boolean {
  return SITE_CFG.siteRoles.includes(role);
}

export function normalizeSiteName(name: string): string {
  return name.trim().replace(/\s+/g, ' ');
}

export function siteNameKey(name: string): string {
  return normalizeSiteName(name).toLowerCase();
}

export function validateSiteName(sites: Pick<Site, 'id' | 'nameKey'>[], name: string, exceptId?: string): string | undefined {
  const normalized = normalizeSiteName(name);
  if (normalized.length < SITE_CFG.nameMinLength) return SITE_MESSAGES.nameEmpty;
  if (normalized.length > SITE_CFG.nameMaxLength) return SITE_MESSAGES.nameTooLong;
  const key = normalized.toLowerCase();
  if (sites.some((site) => site.id !== exceptId && site.nameKey === key)) return SITE_MESSAGES.nameDuplicate;
  return undefined;
}

/** Parses a typed number. Returns null for empty or non numeric text. */
export function parseNumber(text: string): number | null {
  const trimmed = text.trim();
  if (!trimmed || !/^-?\d+(\.\d+)?$/.test(trimmed)) return null;
  return Number(trimmed);
}

export function validateLatitude(value: number | null): string | undefined {
  return value === null || !Number.isFinite(value) || value < SITE_CFG.latitudeMin || value > SITE_CFG.latitudeMax ? SITE_MESSAGES.latitude : undefined;
}

export function validateLongitude(value: number | null): string | undefined {
  return value === null || !Number.isFinite(value) || value < SITE_CFG.longitudeMin || value > SITE_CFG.longitudeMax ? SITE_MESSAGES.longitude : undefined;
}

/** Field errors for the two coordinate inputs. Both empty gives the "pick a location" message. */
export function validateCoordinateText(latText: string, lngText: string): { lat?: string; lng?: string; location?: string } {
  if (!latText.trim() && !lngText.trim()) return { location: SITE_MESSAGES.noLocation };
  return { lat: validateLatitude(parseNumber(latText)), lng: validateLongitude(parseNumber(lngText)) };
}

function wholeInRange(text: string, min: number, max: number): boolean {
  if (!/^\d+$/.test(text.trim())) return false;
  const value = Number(text.trim());
  return value >= min && value <= max;
}

export function validateDistanceText(text: string): string | undefined {
  return wholeInRange(text, SITE_CFG.groupingDistanceMin, SITE_CFG.groupingDistanceMax) ? undefined : SITE_MESSAGES.distance;
}

export function validateWindowText(text: string): string | undefined {
  return wholeInRange(text, SITE_CFG.relatedWindowMin, SITE_CFG.relatedWindowMax) ? undefined : SITE_MESSAGES.window;
}

export function formatSiteCoordinates(site: Pick<Site, 'lat' | 'lng'>): string {
  return `${site.lat.toFixed(SITE_CFG.coordinateDecimals)}, ${site.lng.toFixed(SITE_CFG.coordinateDecimals)}`;
}

export function formatCount(value: number): string {
  return value.toLocaleString('en-US');
}

export function holdsRecords(stats: SiteStats): boolean {
  return stats.devices > 0 || stats.assets > 0 || stats.cables > 0;
}

/** "Bukit Raja holds 7,052 assets and 15,658 cables. Move or remove them first." */
export function describeSiteInUse(name: string, stats: SiteStats): string {
  const parts = (['devices', 'assets', 'cables'] as const)
    .filter((key) => stats[key] > 0)
    .map((key) => `${formatCount(stats[key])} ${stats[key] === 1 ? key.slice(0, -1) : key}`);
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : (parts[0] ?? 'nothing');
  return `${name} holds ${list}. Move or remove them first.`;
}

export type SiteSortKey = 'name' | 'devices' | 'assets' | 'cables';

/** Default order (name ascending) keeps the system site first. Other orders sort every row. */
export function sortSites(sites: Site[], key: SiteSortKey, direction: 'asc' | 'desc'): Site[] {
  const factor = direction === 'asc' ? 1 : -1;
  const isDefault = key === 'name' && direction === 'asc';
  return [...sites].sort((a, b) => {
    if (isDefault && a.isSystem !== b.isSystem) return a.isSystem ? -1 : 1;
    const order = key === 'name' ? a.nameKey.localeCompare(b.nameKey) : a.baselineStats[key] - b.baselineStats[key];
    return order !== 0 ? order * factor : a.nameKey.localeCompare(b.nameKey);
  });
}

/** Resolves a siteId from a URL. `missing` means the notice "This site no longer exists." applies. */
export function resolveSiteParam(sites: Site[], siteId: string | null | undefined) {
  if (!siteId) return { site: undefined, missing: false };
  const site = sites.find((item) => item.id === siteId);
  return { site, missing: !site };
}

// Event grouping and related events (section 5.4)

export interface LocatedEvent {
  id: string;
  siteId?: string;
  at: string;
  location?: { lat: number; lng: number } | null;
}

/** Events of the same site within the distance and the time window of the target event, newest first. */
export function relatedEvents<T extends LocatedEvent>(target: T, events: T[], distanceM: number, windowMin: number): T[] {
  if (!target.location) return [];
  const at = Date.parse(target.at);
  return events
    .filter(
      (event) =>
        event.id !== target.id &&
        event.siteId === target.siteId &&
        event.location &&
        Math.abs(Date.parse(event.at) - at) <= windowMin * 60_000 &&
        haversineDistanceMeters(target.location!, event.location) <= distanceM,
    )
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

/**
 * Groups the events of one site by distance: an event joins a group when it is within the
 * distance of any event already in it. Events without a location are not grouped.
 */
export function getEventGroups<T extends LocatedEvent>(siteId: string, events: T[], distanceM: number): T[][] {
  const pending = events.filter((event) => event.siteId === siteId && event.location);
  const groups: T[][] = [];
  while (pending.length) {
    const group = [pending.shift()!];
    for (let i = 0; i < group.length; i++) {
      for (let j = pending.length - 1; j >= 0; j--) {
        if (haversineDistanceMeters(group[i].location!, pending[j].location!) <= distanceM) group.push(...pending.splice(j, 1));
      }
    }
    groups.push(group);
  }
  return groups;
}

// Mock records and their site

/** The site id of a mock record after any move made in Prototype tools. */
export function recordSiteId(doc: Pick<SitesDocument, 'recordSites'>, kind: SiteRecordKind, recordId: string, fallback: string): string {
  return doc.recordSites[`${kind}:${recordId}`] ?? fallback;
}

/**
 * Applies the register to records that carry a site id and name, so a rename or a move shows at once.
 * Records of a site that is not in the register keep their own name.
 */
export function applyRegister<T>(
  records: T[],
  doc: SitesDocument,
  kind: SiteRecordKind,
  read: (record: T) => { id: string; siteId: string | null },
  write: (record: T, site: Site) => T,
): T[] {
  const byId = new Map(doc.sites.map((site) => [site.id, site]));
  return records.map((record) => {
    const { id, siteId } = read(record);
    const moved = doc.recordSites[`${kind}:${id}`];
    const site = byId.get(moved ?? siteId ?? '');
    return site ? write(record, site) : record;
  });
}

/**
 * Site list for the asset screens and pickers: the register (without the system site, default site
 * first) followed by older mock sites that are not part of the register.
 */
export function toSiteRecords<T extends { id: string; name: string }>(
  doc: SitesDocument,
  legacy: T[],
  seededIds: string[],
  defaultSiteId: string,
): Array<T | { id: string; name: string; centrePoint: { lat: number; lng: number }; boundary: null }> {
  const registered = sortSites(doc.sites.filter((site) => !site.isSystem), 'name', 'asc')
    .sort((a, b) => Number(b.id === defaultSiteId) - Number(a.id === defaultSiteId))
    .map((site) => ({ id: site.id, name: site.name, centrePoint: { lat: site.lat, lng: site.lng }, boundary: null }));
  const known = new Set([...seededIds, ...registered.map((site) => site.id)]);
  const names = new Set(registered.map((site) => site.name.toLowerCase()));
  return [...registered, ...legacy.filter((site) => !known.has(site.id) && !names.has(site.name.toLowerCase()))];
}

/**
 * Renames the site of records that only carry a site name (map features, events). `seededNames` maps the
 * names the mock data was written with to register ids. Unchanged records are returned as is.
 */
export function renameBySeededName<T extends { site?: string }>(records: T[], doc: SitesDocument, seededNames: Map<string, string>): T[] {
  const current = new Map(doc.sites.map((site) => [site.id, site.name]));
  return records.map((record) => {
    const name = current.get(seededNames.get(record.site ?? '') ?? '');
    return name && name !== record.site ? { ...record, site: name } : record;
  });
}

/** Mean position of the sites, used as the first map view for a new site. */
export function averageCentre(sites: Pick<Site, 'lat' | 'lng'>[], fallback = { lat: 2.92239, lng: 101.45717 }) {
  if (!sites.length) return fallback;
  const sum = sites.reduce((total, site) => ({ lat: total.lat + site.lat, lng: total.lng + site.lng }), { lat: 0, lng: 0 });
  const round = (value: number) => Number(value.toFixed(SITE_CFG.coordinateDecimals));
  return { lat: round(sum.lat / sites.length), lng: round(sum.lng / sites.length) };
}

export const SITE_AUDIT_LABELS: Record<SiteAuditAction, string> = {
  'site.created': 'Site created',
  'site.updated': 'Site changed',
  'site.deleted': 'Site deleted',
  'site.grouping.updated': 'Event grouping changed',
};
