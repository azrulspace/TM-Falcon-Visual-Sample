/** Pure Assets rules: permissions, validation, filtering, sorting, URL state and audit text. */
import type { UserRole } from '../../lib/permissions.ts';
import { ASSET_CFG, ASSET_MESSAGES, CATEGORY_COLOURS, CATEGORY_ICON_KEYS, NEPS_STATE_CODES, NO_STATE, PROTECTION_CABLE_CODE } from './config.ts';
import { normalizeHex } from '../../lib/colour.ts';
import type { Asset, AssetAudit, AssetErrorCode, AssetInput, AssetsSnapshot, Cable, Category, FeatureState, PassiveProtection, ProtectionInput } from './types.ts';

export class AssetsError extends Error {
  code: AssetErrorCode;
  constructor(code: AssetErrorCode, message: string) {
    super(message);
    this.name = 'AssetsError';
    this.code = code;
  }
}

export function toAssetSaveError(error: unknown): { message: string; conflict: boolean } {
  if (error instanceof AssetsError) return { message: error.message, conflict: error.code === 'conflict' };
  return { message: ASSET_MESSAGES.failure, conflict: false };
}

export interface AssetPermissions {
  /** Add, edit, delete and restore assets, cables and passive protection. */
  canEdit: boolean;
  /** Change Categories, Feature states and Import. */
  canAdmin: boolean;
}

export function getAssetRegisterPermissions(role: UserRole): AssetPermissions {
  return { canEdit: ASSET_CFG.editorRoles.includes(role), canAdmin: ASSET_CFG.adminRoles.includes(role) };
}

/** Plain code point order: fast on thirty thousand rows and the same in every browser. */
export const compareText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export const sortByCode = <T extends { code: string; id: string }>(records: T[]): T[] => records.sort((a, b) => compareText(a.code, b.code) || compareText(a.id, b.id));

export const normalizeText = (value: string) => value.trim().replace(/\s+/g, ' ');

export type ListSortKey = 'code' | 'name' | 'category' | 'className' | 'site' | 'featureState' | 'tags';

export interface ListQuery {
  search: string;
  /** Category codes. Empty means all. */
  categories: string[];
  siteId: string;
  /** A feature state code, NO_STATE for records without one, or empty for all. */
  featureState: string;
  status: 'active' | 'deleted';
  /** Tag ids chosen in the tag filter. */
  tags: string[];
  tagMatch: 'any' | 'all';
  /** A risk level, 'none' for not reviewed, or empty for all. */
  risk: '' | 'Low' | 'Medium' | 'High' | 'none';
  /** Only assets with at least one tag, as linked from a site. */
  tagged: boolean;
  sort: ListSortKey;
  direction: 'asc' | 'desc';
  page: number;
  pageSize: number;
}

export const DEFAULT_LIST_QUERY: ListQuery = {
  search: '',
  categories: [],
  siteId: '',
  featureState: '',
  status: 'active',
  tags: [],
  tagMatch: 'any',
  risk: '',
  tagged: false,
  sort: 'code',
  direction: 'asc',
  page: 1,
  pageSize: ASSET_CFG.pageSize,
};

const SORT_KEYS: ListSortKey[] = ['code', 'name', 'category', 'className', 'site', 'featureState', 'tags'];
const PAGE_SIZES = [10, 25, 50, 100];

/**
 * Reads the list state from the address. An unknown site is reported and ignored.
 * Unknown categories and feature states are ignored.
 */
export function parseListQuery(
  params: URLSearchParams,
  known: { categories: readonly string[]; siteIds: readonly string[]; featureStates: readonly string[] },
): { query: ListQuery; unknownSite: boolean } {
  const siteParam = params.get('siteId') ?? '';
  const unknownSite = Boolean(siteParam) && !known.siteIds.includes(siteParam);
  const state = params.get('featureState') ?? '';
  const sort = params.get('sort') as ListSortKey | null;
  const page = Number(params.get('page'));
  const size = Number(params.get('size'));
  return {
    unknownSite,
    query: {
      search: params.get('q') ?? '',
      categories: (params.get('categories') ?? '').split(',').filter((code) => known.categories.includes(code)),
      siteId: unknownSite ? '' : siteParam,
      featureState: state === NO_STATE || known.featureStates.includes(state) ? state : '',
      status: params.get('status') === 'deleted' ? 'deleted' : 'active',
      tags: [...new Set((params.get('tags') ?? '').split(',').map((id) => id.trim()).filter(Boolean))],
      tagMatch: params.get('tagMatch') === 'all' ? 'all' : 'any',
      risk: (['Low', 'Medium', 'High', 'none'] as const).find((level) => level === params.get('risk')) ?? '',
      tagged: params.get('tagged') === 'any',
      sort: sort && SORT_KEYS.includes(sort) ? sort : 'code',
      direction: params.get('dir') === 'desc' ? 'desc' : 'asc',
      page: Number.isInteger(page) && page > 0 ? page : 1,
      pageSize: PAGE_SIZES.includes(size) ? size : ASSET_CFG.pageSize,
    },
  };
}

export function buildListParams(query: ListQuery): URLSearchParams {
  const params = new URLSearchParams();
  if (query.search) params.set('q', query.search);
  if (query.categories.length) params.set('categories', query.categories.join(','));
  if (query.siteId) params.set('siteId', query.siteId);
  if (query.featureState) params.set('featureState', query.featureState);
  if (query.status === 'deleted') params.set('status', 'deleted');
  if (query.tags.length) params.set('tags', query.tags.join(','));
  if (query.tags.length && query.tagMatch === 'all') params.set('tagMatch', 'all');
  if (query.risk) params.set('risk', query.risk);
  if (query.tagged) params.set('tagged', 'any');
  if (query.sort !== 'code') params.set('sort', query.sort);
  if (query.direction === 'desc') params.set('dir', 'desc');
  if (query.page > 1) params.set('page', String(query.page));
  if (query.pageSize !== ASSET_CFG.pageSize) params.set('size', String(query.pageSize));
  return params;
}

export const hasListFilters = (query: ListQuery) => Boolean(query.search || query.categories.length || query.siteId || query.featureState || query.tags.length || query.risk || query.tagged);

interface Listed {
  id: string;
  code: string;
  name: string;
  categoryCode: string;
  siteId: string;
  featureStateCode: string | null;
  deleted: boolean;
  className?: string | null;
}

/**
 * Filters and sorts records already ordered by code. `labels` gives the texts the sorted
 * columns show, so sorting follows what the reader sees.
 */
export function queryRecords<T extends Listed>(
  records: T[],
  query: ListQuery,
  labels: {
    site: (id: string) => string;
    featureState: (code: string | null) => string;
    /** Number of tags of a record, for sorting by the Tags column. */
    tagCount?: (id: string) => number;
  },
  /** A further condition, such as the tag and risk filters of the asset list. */
  also?: (record: T) => boolean,
): T[] {
  const needle = query.search.trim().toLowerCase();
  const categories = query.categories.length ? new Set(query.categories) : null;
  const deleted = query.status === 'deleted';
  const matches = records.filter(
    (record) =>
      record.deleted === deleted &&
      (!categories || categories.has(record.categoryCode)) &&
      (!query.siteId || record.siteId === query.siteId) &&
      (!query.featureState || (query.featureState === NO_STATE ? record.featureStateCode === null : record.featureStateCode === query.featureState)) &&
      (!needle || record.code.toLowerCase().includes(needle) || record.name.toLowerCase().includes(needle)) &&
      (!also || also(record)),
  );
  if (query.sort === 'code') return query.direction === 'asc' ? matches : matches.reverse();
  const sign = query.direction === 'asc' ? 1 : -1;
  if (query.sort === 'tags') {
    const count = labels.tagCount ?? (() => 0);
    return matches.sort((a, b) => (count(a.id) === count(b.id) ? 0 : count(a.id) > count(b.id) ? sign : -sign));
  }
  const value: Record<Exclude<ListSortKey, 'code' | 'tags'>, (record: T) => string> = {
    name: (record) => record.name,
    category: (record) => record.categoryCode,
    className: (record) => record.className ?? '',
    site: (record) => labels.site(record.siteId),
    featureState: (record) => labels.featureState(record.featureStateCode),
  };
  const read = value[query.sort];
  // The sort is stable, so equal values stay in code order.
  return matches.sort((a, b) => sign * compareText(read(a), read(b)));
}

export function pageOf<T>(records: T[], page: number, pageSize: number): { rows: T[]; page: number; pages: number } {
  const pages = Math.max(1, Math.ceil(records.length / pageSize));
  const current = Math.min(Math.max(1, page), pages);
  return { rows: records.slice((current - 1) * pageSize, current * pageSize), page: current, pages };
}

export const formatNumber = (value: number) => value.toLocaleString('en-US');
export const countLabel = (value: number, singular: string, plural = `${singular}s`) => `${formatNumber(value)} ${value === 1 ? singular : plural}`;

export interface RecordCounts {
  assetsBySite: Record<string, number>;
  cablesBySite: Record<string, number>;
  assetsByState: Record<string, number>;
  cablesByState: Record<string, number>;
  byCategory: Record<string, number>;
}

/** Counts are always derived from the active records, never stored. */
export function countRecords(snapshot: Pick<AssetsSnapshot, 'assets' | 'cables' | 'protections'>): RecordCounts {
  const counts: RecordCounts = { assetsBySite: {}, cablesBySite: {}, assetsByState: {}, cablesByState: {}, byCategory: {} };
  const add = (target: Record<string, number>, key: string) => {
    target[key] = (target[key] ?? 0) + 1;
  };
  for (const asset of snapshot.assets) {
    if (asset.deleted) continue;
    add(counts.assetsBySite, asset.siteId);
    add(counts.assetsByState, asset.featureStateCode ?? NO_STATE);
    add(counts.byCategory, asset.categoryCode);
  }
  for (const cable of snapshot.cables) {
    if (cable.deleted) continue;
    add(counts.cablesBySite, cable.siteId);
    add(counts.cablesByState, cable.featureStateCode ?? NO_STATE);
    add(counts.byCategory, cable.categoryCode);
  }
  for (const protection of snapshot.protections) if (!protection.deleted) add(counts.byCategory, protection.typeCode);
  return counts;
}

const countCache = new WeakMap<object, RecordCounts>();

/** `countRecords` computed once per snapshot, for the many places that show site counts. */
export function cachedCounts(snapshot: Pick<AssetsSnapshot, 'assets' | 'cables' | 'protections'>): RecordCounts {
  let counts = countCache.get(snapshot);
  if (!counts) countCache.set(snapshot, (counts = countRecords(snapshot)));
  return counts;
}

export type AssetFieldErrors = Partial<Record<'code' | 'name' | 'categoryCode' | 'siteId' | 'parentId' | 'featureStateCode' | 'location' | 'note', string>>;

/** Every rule of the asset form. `exceptId` is the asset being edited. */
export function validateAsset(snapshot: Pick<AssetsSnapshot, 'assets' | 'assetById' | 'featureStates'>, input: AssetInput, exceptId?: string): AssetFieldErrors {
  const errors: AssetFieldErrors = {};
  const code = normalizeText(input.code);
  const name = normalizeText(input.name);
  if (!code) errors.code = ASSET_MESSAGES.codeEmpty;
  else if (code.length > ASSET_CFG.codeMaxLength) errors.code = ASSET_MESSAGES.codeTooLong;
  else {
    const key = code.toLowerCase();
    // Deleted assets keep their code, so a restore can never create a duplicate.
    if (snapshot.assets.some((asset) => asset.id !== exceptId && asset.code.toLowerCase() === key)) errors.code = ASSET_MESSAGES.codeDuplicate;
  }
  if (!name) errors.name = ASSET_MESSAGES.nameEmpty;
  else if (name.length > ASSET_CFG.nameMaxLength) errors.name = ASSET_MESSAGES.nameTooLong;
  if (!input.categoryCode) errors.categoryCode = ASSET_MESSAGES.noCategory;
  if (!input.siteId) errors.siteId = ASSET_MESSAGES.noSite;
  if (input.featureStateCode && !snapshot.featureStates.some((state) => state.code === input.featureStateCode)) errors.featureStateCode = ASSET_MESSAGES.noFeatureState;
  if (input.lat === null || input.lng === null || !Number.isFinite(input.lat) || !Number.isFinite(input.lng) || Math.abs(input.lat) > 90 || Math.abs(input.lng) > 180)
    errors.location = ASSET_MESSAGES.noLocation;
  if (input.note.length > ASSET_CFG.noteMaxLength) errors.note = ASSET_MESSAGES.noteTooLong;
  if (input.parentId) {
    const parent = snapshot.assetById.get(input.parentId);
    if (exceptId && wouldCycle(snapshot.assetById, exceptId, input.parentId)) errors.parentId = ASSET_MESSAGES.ownParent;
    else if (!parent || parent.siteId !== input.siteId) errors.parentId = ASSET_MESSAGES.parentSite;
  }
  return errors;
}

/** True when making `parentId` the parent of `id` would close a loop. */
export function wouldCycle(assetById: Map<string, Asset>, id: string, parentId: string): boolean {
  const seen = new Set<string>();
  for (let current: string | null = parentId; current && !seen.has(current); current = assetById.get(current)?.parentId ?? null) {
    if (current === id) return true;
    seen.add(current);
  }
  return false;
}

export const activeChildren = (assets: Asset[], id: string) => assets.filter((asset) => !asset.deleted && asset.parentId === id);

export function describeParentBlock(children: number): string {
  return children === 1
    ? 'This asset is the parent of 1 asset. Change its parent first.'
    : `This asset is the parent of ${formatNumber(children)} assets. Change their parent first.`;
}

export const categoriesOf = (categories: Category[], codes: readonly string[]) => codes.flatMap((code) => categories.find((category) => category.code === code) ?? []);

export const stateLabel = (states: FeatureState[], code: string | null) => (code ? (states.find((state) => state.code === code)?.name ?? code) : 'Not set');

const ACTION_LABELS: Record<AssetAudit['action'], string> = {
  created: 'Created',
  updated: 'Edited',
  state_changed: 'Feature state changed',
  moved: 'Moved to another site',
  deleted: 'Deleted',
  restored: 'Restored',
  imported: 'Imported',
};

export const auditTitle = (entry: AssetAudit) => ACTION_LABELS[entry.action];

/** One line per changed field: label, old value and new value. */
export function auditChanges(entry: AssetAudit): Array<{ field: string; before: string; after: string }> {
  if (!entry.before || !entry.after) return [];
  return Object.keys(entry.after).map((field) => ({ field, before: entry.before![field] ?? 'Not set', after: entry.after![field] }));
}

/** The readable values of a record, used for before and after in the audit trail. */
export function describeFields(
  record: Asset | Cable,
  labels: { site: (id: string) => string; featureState: (code: string | null) => string; asset: (id: string | null) => string },
): Record<string, string> {
  const common = {
    Site: labels.site(record.siteId),
    'Feature state': labels.featureState(record.featureStateCode),
    Note: record.note || 'Not set',
  };
  if ('lat' in record) {
    return {
      Code: record.code,
      Name: record.name,
      Category: record.categoryCode,
      ...common,
      Parent: labels.asset(record.parentId),
      Location: `${record.lat.toFixed(ASSET_CFG.coordinateDecimals)}, ${record.lng.toFixed(ASSET_CFG.coordinateDecimals)}`,
    };
  }
  return { Class: record.className ?? 'Not set', ...common };
}

export function changedFields(before: Record<string, string>, after: Record<string, string>) {
  const fields = Object.keys(after).filter((field) => before[field] !== after[field]);
  return fields.length
    ? { before: Object.fromEntries(fields.map((field) => [field, before[field]])), after: Object.fromEntries(fields.map((field) => [field, after[field]])) }
    : null;
}

/** An edit that only moved the site or only changed the state is named after that change. */
export function editAction(fields: string[]): AssetAudit['action'] {
  if (fields.length === 1 && fields[0] === 'Feature state') return 'state_changed';
  if (fields.includes('Site')) return 'moved';
  return 'updated';
}

/** Calendar date such as "Nov 19, 2026". It has no time, so no zone shift applies. */
export function formatCalendarDate(value: string): string {
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? 'Not set' : new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(date);
}

/** Today in Malaysia as year month day. */
export const todayMYT = (now: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kuala_Lumpur', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);

export const formatLength = (metres: number) => `${Number(metres.toFixed(1)).toLocaleString('en-US')} m`;

/** The span caption in the staging form, such as FDCBL, FD6 and its length. */
export const spanName = (cable: Pick<Cable, 'spanLabel' | 'code'>) => cable.spanLabel ?? cable.code;

export type ProtectionErrors = Partial<Record<'span' | 'lengthM' | 'installedAt' | 'note', string>>;

export function validateProtection(cable: Cable | undefined, input: ProtectionInput, spanLengthM: number, today: string): ProtectionErrors {
  const errors: ProtectionErrors = {};
  if (!cable || cable.deleted || cable.siteId !== input.siteId) errors.span = ASSET_MESSAGES.noSpan;
  else if (cable.categoryCode !== PROTECTION_CABLE_CODE) errors.span = ASSET_MESSAGES.wrongSpan;
  if (input.lengthM === null || !Number.isFinite(input.lengthM) || input.lengthM <= 0) errors.lengthM = ASSET_MESSAGES.noLength;
  // Compared to one decimal, the precision the span length is shown with.
  else if (!errors.span && input.lengthM > Math.round(spanLengthM * 10) / 10) errors.lengthM = ASSET_MESSAGES.longLength;
  const parsed = new Date(`${input.installedAt}T00:00:00Z`);
  if (!/^\d{4}\D\d{2}\D\d{2}$/.test(input.installedAt) || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== input.installedAt || input.installedAt > today)
    errors.installedAt = ASSET_MESSAGES.badDate;
  if (input.note.length > ASSET_CFG.noteMaxLength) errors.note = ASSET_MESSAGES.noteTooLong;
  return errors;
}

export function queryProtections(records: PassiveProtection[], query: Pick<ListQuery, 'search' | 'siteId' | 'status'>, cableCode: (id: string) => string): PassiveProtection[] {
  const needle = query.search.trim().toLowerCase();
  return sortByCode(
    records.filter(
      (record) =>
        record.deleted === (query.status === 'deleted') &&
        (!query.siteId || record.siteId === query.siteId) &&
        (!needle || [record.code, record.spanLabel, cableCode(record.cableId)].some((text) => text.toLowerCase().includes(needle))),
    ),
  );
}

export type CategoryErrors = Partial<Record<'name' | 'colour' | 'icon', string>>;

export function validateCategory(categories: Category[], code: string, change: Pick<Category, 'name' | 'colour' | 'icon'>): CategoryErrors {
  const errors: CategoryErrors = {};
  const current = categories.find((category) => category.code === code);
  const name = normalizeText(change.name);
  if (!name) errors.name = ASSET_MESSAGES.categoryName;
  else if (name.length > ASSET_CFG.categoryNameMaxLength) errors.name = ASSET_MESSAGES.categoryNameTooLong;
  else if (categories.some((other) => other.code !== code && other.kind === current?.kind && other.name.toLowerCase() === name.toLowerCase())) errors.name = ASSET_MESSAGES.nameUsed;
  if (!(CATEGORY_COLOURS as readonly string[]).includes(change.colour) && !normalizeHex(change.colour)) errors.colour = ASSET_MESSAGES.badColour;
  if (!(CATEGORY_ICON_KEYS as readonly string[]).includes(change.icon)) errors.icon = 'Pick an icon from the list.';
  return errors;
}

export type StateErrors = Partial<Record<'code' | 'name' | 'order', string>>;

export function validateFeatureState(states: FeatureState[], input: FeatureState, existingCode?: string): StateErrors {
  const errors: StateErrors = {};
  const code = input.code.trim().toUpperCase();
  const name = normalizeText(input.name);
  if (!existingCode) {
    if (!code) errors.code = ASSET_MESSAGES.codeEmpty;
    else if (code.length > ASSET_CFG.stateCodeMaxLength) errors.code = ASSET_MESSAGES.stateCodeTooLong;
    else if (states.some((state) => state.code.toUpperCase() === code) || code === NO_STATE.toUpperCase()) errors.code = ASSET_MESSAGES.codeDuplicate;
  }
  if (!name) errors.name = ASSET_MESSAGES.nameEmpty;
  else if (name.length > ASSET_CFG.stateNameMaxLength) errors.name = ASSET_MESSAGES.stateNameTooLong;
  else if (states.some((state) => state.code !== existingCode && state.name.toLowerCase() === name.toLowerCase())) errors.name = ASSET_MESSAGES.nameUsed;
  if (!Number.isInteger(input.order) || input.order < 1) errors.order = ASSET_MESSAGES.stateOrder;
  return errors;
}

/** Why a feature state cannot be deleted, or nothing. Soft deleted records still count as use. */
export function featureStateBlock(snapshot: Pick<AssetsSnapshot, 'assets' | 'cables'>, state: FeatureState): string | undefined {
  if (NEPS_STATE_CODES.includes(state.code)) return ASSET_MESSAGES.nepsState;
  const assets = snapshot.assets.filter((asset) => asset.featureStateCode === state.code);
  const cables = snapshot.cables.filter((cable) => cable.featureStateCode === state.code);
  if (!assets.length && !cables.length) return undefined;
  const active = [
    [assets.filter((asset) => !asset.deleted).length, 'asset'] as const,
    [cables.filter((cable) => !cable.deleted).length, 'cable'] as const,
  ].filter(([count]) => count > 0);
  if (!active.length) return `${state.name} is used by deleted records and cannot be deleted.`;
  return `${state.name} is used by ${active.map(([count, noun]) => countLabel(count, noun)).join(' and ')} and cannot be deleted.`;
}

/** Assets by code or name and cables by code, a few of each, for global search. */
export function searchRegister(snapshot: Pick<AssetsSnapshot, 'assets' | 'cables'>, text: string, limit = 8): { assets: Asset[]; cables: Cable[] } {
  const needle = text.trim().toLowerCase();
  if (needle.length < 2) return { assets: [], cables: [] };
  const first = <T>(records: T[], matches: (record: T) => boolean) => {
    const found: T[] = [];
    for (const record of records) if (matches(record) && found.push(record) === limit) break;
    return found;
  };
  return {
    assets: first(snapshot.assets, (asset) => !asset.deleted && (asset.code.toLowerCase().includes(needle) || asset.name.toLowerCase().includes(needle))),
    cables: first(snapshot.cables, (cable) => !cable.deleted && cable.code.toLowerCase().includes(needle)),
  };
}
