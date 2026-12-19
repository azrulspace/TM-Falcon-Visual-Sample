/**
 * Local implementation of AssetsApi. The generated base data lives in memory. One JSON document
 * stores only the changes, written atomically with their audit entries, with simulated latency,
 * failure and conflict injection and cross tab sync.
 */
import { createMemoryTextStorage, type TextStorage } from '../../lib/jsonStorage.ts';
import type { UserRole } from '../../lib/permissions.ts';
import { buildSitesSeed } from '../sites/seed.ts';
import { ASSETS_SCHEMA_VERSION, ASSETS_STORAGE_KEY, ASSET_CATEGORY_CODES, ASSET_CFG, ASSET_MESSAGES } from './config.ts';
import { normalizeHex } from '../../lib/colour.ts';
import { parseZipName, reviewFile, siteCodesOf } from './importRules.ts';
import { cableLine, lineLengthM, lineMidpoint } from './geometry.ts';
import { SEED_CATEGORIES, SEED_FEATURE_STATES, generateAssets, generateCables, seedImports, seedProtections, hashText, protectionCode, seededId, seededRandom } from './mockData.ts';
import {
  AssetsError,
  activeChildren,
  changedFields,
  describeFields,
  describeParentBlock,
  editAction,
  featureStateBlock,
  formatCalendarDate,
  formatLength,
  spanName,
  todayMYT,
  validateCategory,
  validateFeatureState,
  validateProtection,
  getAssetRegisterPermissions,
  normalizeText,
  sortByCode,
  stateLabel,
  validateAsset,
} from './rules.ts';
import type { Asset, AssetAudit, AssetFailureKind, AssetInput, AssetsApi, AssetsDocument, AssetsSnapshot, Cable, CableInput, Category, FeatureState, ImportJob, PassiveProtection, ProtectionInput } from './types.ts';

export interface BaseData {
  assets: Asset[];
  cables: Cable[];
}

let sharedBase: BaseData | undefined;
/** Generated once per page load and shared by every adapter, including self checks. */
export function baseData(): BaseData {
  return (sharedBase ??= { assets: generateAssets(), cables: generateCables() });
}

export interface LocalAssetsOptions {
  storage: TextStorage;
  base?: () => BaseData;
  /** Current site names for audit text. Defaults to the seeded names. */
  siteName?: (id: string) => string;
  /** Site centre points for line shapes. Defaults to the seeded sites. */
  siteCentre?: (id: string) => { lat: number; lng: number } | undefined;
  now?: () => Date;
  latencyMs?: number;
}

export function buildAssetsSeed(base: BaseData, now: Date): AssetsDocument {
  const home = new Map(buildSitesSeed(new Date(0)).sites.map((site) => [site.id, { lat: site.lat, lng: site.lng }]));
  return {
    schemaVersion: ASSETS_SCHEMA_VERSION,
    revision: 1,
    lastWriteAt: now.toISOString(),
    assets: {},
    cables: {},
    protections: seedProtections(base.cables, (cable) => lineMidpoint(cableLine(cable, home.get(cable.homeSiteId)!))),
    categories: SEED_CATEGORIES.map((category) => ({ ...category })),
    featureStates: SEED_FEATURE_STATES.map((state) => ({ ...state })),
    imports: seedImports(),
    audit: [],
  };
}

export function parseAssetsDocument(text: string | null): AssetsDocument | null {
  if (text === null) return null;
  try {
    const value = JSON.parse(text) as Partial<AssetsDocument>;
    const lists = [value.protections, value.categories, value.featureStates, value.imports, value.audit];
    if (value.schemaVersion !== ASSETS_SCHEMA_VERSION || !lists.every(Array.isArray) || !value.assets || !value.cables) return null;
    return value as AssetsDocument;
  } catch {
    return null;
  }
}

/** Base records with stored changes applied, followed by records created in this browser. */
function merge<T extends { id: string; code: string }>(base: T[], overlay: Record<string, T>): T[] {
  const left = new Set(Object.keys(overlay));
  if (!left.size) return base;
  const merged = base.map((record) => {
    if (!left.has(record.id)) return record;
    left.delete(record.id);
    return overlay[record.id];
  });
  for (const id of left) merged.push(overlay[id]);
  return merged;
}

const sleep = (ms: number) => (ms > 0 ? new Promise<void>((resolve) => setTimeout(resolve, ms)) : Promise.resolve());

export function createLocalAssetsAdapter(options: LocalAssetsOptions): AssetsApi {
  const { storage } = options;
  const base = options.base ?? baseData;
  const now = options.now ?? (() => new Date());
  const latency = options.latencyMs ?? ASSET_CFG.simulatedLatencyMs;
  const seededNames = new Map(buildSitesSeed(new Date(0)).sites.map((site) => [site.id, site.name]));
  const siteName = options.siteName ?? ((id: string) => seededNames.get(id) ?? id);
  const seededCentres = new Map(buildSitesSeed(new Date(0)).sites.map((site) => [site.id, { lat: site.lat, lng: site.lng }]));
  const siteCentre = (id: string) => options.siteCentre?.(id) ?? seededCentres.get(id) ?? { lat: 2.92239, lng: 101.45717 };
  let failure: AssetFailureKind = 'none';
  let role: UserRole = 'Admin';
  let actor = 'Admin (sample)';
  let counter = 0;
  const listeners = new Set<() => void>();
  let detach: (() => void) | null = null;
  let doc: AssetsDocument | undefined;
  let snapshot: AssetsSnapshot | undefined;
  let sortedBase: BaseData | undefined;
  const nextNumber = () => Math.floor(Math.random() * 1e6) * 1000 + (counter++ % 1000) + 100000;

  const orderedBase = () => (sortedBase ??= { assets: sortByCode([...base().assets]), cables: sortByCode([...base().cables]) });

  function current(): AssetsDocument {
    if (doc) return doc;
    const stored = parseAssetsDocument(storage.read());
    if (stored) return (doc = stored);
    // Missing, broken or older data falls back to the seed.
    doc = buildAssetsSeed(base(), now());
    try {
      storage.write(JSON.stringify(doc));
    } catch {
      /* Without storage the changes last until reload. */
    }
    return doc;
  }

  function getSnapshot(): AssetsSnapshot {
    if (snapshot) return snapshot;
    const source = current();
    const ordered = orderedBase();
    const changedAssets = Object.keys(source.assets).length > 0;
    const changedCables = Object.keys(source.cables).length > 0;
    const assets = changedAssets ? sortByCode([...merge(ordered.assets, source.assets)]) : ordered.assets;
    const cables = changedCables ? sortByCode([...merge(ordered.cables, source.cables)]) : ordered.cables;
    snapshot = {
      revision: source.revision,
      assets,
      cables,
      assetById: new Map(assets.map((asset) => [asset.id, asset])),
      cableById: new Map(cables.map((cable) => [cable.id, cable])),
      protections: source.protections,
      categories: source.categories,
      featureStates: [...source.featureStates].sort((a, b) => a.order - b.order),
      imports: source.imports,
      audit: source.audit,
    };
    return snapshot;
  }

  function replaceDocument(next: AssetsDocument) {
    doc = next;
    snapshot = undefined;
    listeners.forEach((listener) => listener());
  }

  function refresh() {
    const stored = parseAssetsDocument(storage.read());
    if (stored && stored.revision !== current().revision) replaceDocument(stored);
  }

  async function wait() {
    await sleep(failure === 'slow' ? ASSET_CFG.slowNetworkLatencyMs : latency);
  }

  async function mutate<T>(change: (draft: AssetsDocument, view: AssetsSnapshot) => T, needs: 'edit' | 'admin' | 'install' = 'edit'): Promise<T> {
    const permissions = getAssetRegisterPermissions(role);
    const allowed = needs === 'admin' ? permissions.canAdmin : needs === 'install' ? ASSET_CFG.installRoles.includes(role) : permissions.canEdit;
    if (!allowed) throw new AssetsError('forbidden', ASSET_MESSAGES.forbidden);
    await wait();
    if (failure === 'fail') {
      failure = 'none';
      throw new AssetsError('failure', ASSET_MESSAGES.failure);
    }
    if (failure === 'conflict') {
      failure = 'none';
      throw new AssetsError('conflict', ASSET_MESSAGES.conflict);
    }
    const stored = parseAssetsDocument(storage.read());
    if (stored && stored.revision > current().revision) {
      replaceDocument(stored);
      throw new AssetsError('conflict', ASSET_MESSAGES.conflict);
    }
    return write(change);
  }

  /** Applies a change to a copy of the document and stores it in one write. */
  function write<T>(change: (draft: AssetsDocument, view: AssetsSnapshot) => T): T {
    const view = getSnapshot();
    const source = current();
    const draft: AssetsDocument = {
      ...source,
      assets: { ...source.assets },
      cables: { ...source.cables },
      protections: [...source.protections],
      categories: [...source.categories],
      featureStates: [...source.featureStates],
      imports: [...source.imports],
      audit: [...source.audit],
    };
    const result = change(draft, view);
    draft.revision = source.revision + 1;
    draft.lastWriteAt = now().toISOString();
    try {
      storage.write(JSON.stringify(draft));
    } catch {
      throw new AssetsError('failure', ASSET_MESSAGES.failure);
    }
    replaceDocument(draft);
    return result;
  }

  function audit(draft: AssetsDocument, entry: Omit<AssetAudit, 'id' | 'at' | 'actor'>) {
    draft.audit.unshift({ id: seededId('audit', nextNumber()), at: now().toISOString(), actor, ...entry });
  }

  const labels = (view: AssetsSnapshot) => ({
    site: siteName,
    featureState: (code: string | null) => stateLabel(view.featureStates, code),
    asset: (id: string | null) => (id ? (view.assetById.get(id)?.code ?? 'Not set') : 'Not set'),
  });

  function findAsset(view: AssetsSnapshot, id: string): Asset {
    const asset = view.assetById.get(id);
    if (!asset) throw new AssetsError('not_found', ASSET_MESSAGES.assetNotFound);
    return asset;
  }

  function findCable(view: AssetsSnapshot, id: string): Cable {
    const cable = view.cableById.get(id);
    if (!cable) throw new AssetsError('not_found', ASSET_MESSAGES.cableNotFound);
    return cable;
  }

  function assetFields(view: AssetsSnapshot, input: AssetInput, exceptId?: string) {
    const errors = validateAsset(view, input, exceptId);
    const first = Object.values(errors)[0];
    if (first) throw new AssetsError(errors.code === ASSET_MESSAGES.codeDuplicate ? 'duplicate' : 'validation', first);
    return {
      code: normalizeText(input.code),
      name: normalizeText(input.name),
      categoryCode: input.categoryCode,
      siteId: input.siteId,
      parentId: input.parentId,
      featureStateCode: input.featureStateCode,
      lat: input.lat!,
      lng: input.lng!,
      note: input.note.trim(),
    };
  }

  /** Writes an edited record and its audit entry. Nothing happens when no field changed. */
  function save<T extends Asset | Cable>(draft: AssetsDocument, view: AssetsSnapshot, kind: 'asset' | 'cable', previous: T, next: T): T {
    const changes = changedFields(describeFields(previous, labels(view)), describeFields(next, labels(view)));
    if (!changes) return previous;
    const saved = { ...next, updatedAt: now().toISOString() };
    if (kind === 'asset') draft.assets[saved.id] = saved as Asset;
    else draft.cables[saved.id] = saved as Cable;
    audit(draft, { action: editAction(Object.keys(changes.after)), entityType: kind, entityId: saved.id, ...changes });
    return saved;
  }

  function setDeleted<T extends Asset | Cable>(draft: AssetsDocument, kind: 'asset' | 'cable', record: T, deleted: boolean): T {
    if (record.deleted === deleted) return record;
    const saved = { ...record, deleted, updatedAt: now().toISOString() };
    if (kind === 'asset') draft.assets[saved.id] = saved as Asset;
    else draft.cables[saved.id] = saved as Cable;
    audit(draft, { action: deleted ? 'deleted' : 'restored', entityType: kind, entityId: record.id });
    return saved;
  }

  const spanLength = (cable: Cable) => cable.lengthM ?? lineLengthM(cableLine(cable, siteCentre(cable.homeSiteId)));

  const describeProtection = (view: AssetsSnapshot, item: PassiveProtection) => ({
    Site: siteName(item.siteId),
    Span: `${view.cableById.get(item.cableId)?.categoryCode ?? ''} ${item.spanLabel}`.trim(),
    Length: formatLength(item.lengthM),
    'Installation date': formatCalendarDate(item.installedAt),
    Note: item.note || 'Not set',
  });

  function findProtection(view: AssetsSnapshot, id: string): PassiveProtection {
    const item = view.protections.find((entry) => entry.id === id);
    if (!item) throw new AssetsError('not_found', ASSET_MESSAGES.protectionNotFound);
    return item;
  }

  function protectionFields(view: AssetsSnapshot, input: ProtectionInput) {
    const cable = view.cableById.get(input.cableId);
    const first = Object.values(validateProtection(cable, input, cable ? spanLength(cable) : 0, todayMYT(now())))[0];
    if (first) throw new AssetsError('validation', first);
    return { ...input, lengthM: input.lengthM!, note: input.note.trim(), spanLabel: spanName(cable!) };
  }

  const putProtection = (draft: AssetsDocument, item: PassiveProtection) => {
    draft.protections = draft.protections.map((entry) => (entry.id === item.id ? item : entry));
    return item;
  };

  function setProtectionDeleted(draft: AssetsDocument, item: PassiveProtection, deleted: boolean) {
    if (item.deleted === deleted) return item;
    audit(draft, { action: deleted ? 'deleted' : 'restored', entityType: 'protection', entityId: item.id });
    return putProtection(draft, { ...item, deleted, updatedAt: now().toISOString() });
  }

  function addJob(draft: AssetsDocument, job: Omit<ImportJob, 'id' | 'at' | 'userName'>): ImportJob {
    const saved: ImportJob = { id: seededId('import', nextNumber()), at: now().toISOString(), userName: actor.replace(' (sample)', ''), ...job };
    draft.imports.unshift(saved);
    audit(draft, { action: 'imported', entityType: 'import', entityId: saved.id });
    return saved;
  }

  const emptyCounts = { added: 0, updated: 0, unchanged: 0, rejected: 0, rejectedRows: [] };

  /** Adds up to six records per file and marks the updated ones, all in the one draft. */
  function applyImport(draft: AssetsDocument, view: AssetsSnapshot, fileNames: string[], sites: Record<string, string>): ImportJob {
    const results = fileNames.map(reviewFile);
    const batch = nextNumber().toString(36).toUpperCase();
    const at = now().toISOString();
    results.forEach((result, fileIndex) => {
      const codes = parseZipName(result.name).siteCodes;
      const isAsset = (ASSET_CATEGORY_CODES as readonly string[]).includes(result.layer);
      const random = seededRandom(hashText(`${result.name}:${batch}`));
      for (let index = 0; index < result.added; index += 1) {
        const siteCode = codes[index % codes.length];
        const siteId = sites[siteCode];
        const centre = siteCentre(siteId);
        const code = `${siteCode}_IMP${batch}_${fileIndex + 1}_${String(index + 1).padStart(2, '0')}`;
        const common = { code, name: code, categoryCode: result.layer, siteId, featureStateCode: 'PPF', note: '', updatedAt: at, deleted: false };
        if (isAsset) {
          const asset: Asset = { id: seededId('asset', nextNumber()), ...common, parentId: null, lat: Number((centre.lat + (random() - 0.5) * 0.02).toFixed(6)), lng: Number((centre.lng + (random() - 0.5) * 0.02).toFixed(6)) };
          draft.assets[asset.id] = asset;
          audit(draft, { action: 'imported', entityType: 'asset', entityId: asset.id });
        } else {
          const id = seededId('cable', nextNumber());
          const cable: Cable = { id, ...common, className: null, sourceId: String(hashText(id)), spanLabel: result.layer === 'FDCBL' ? `FD${index + 1}` : null, lengthM: null, homeSiteId: siteId };
          draft.cables[cable.id] = cable;
          audit(draft, { action: 'imported', entityType: 'cable', entityId: cable.id });
        }
      }
      const targets = new Set(codes.map((siteCode) => sites[siteCode]));
      const existing: Array<Asset | Cable> = isAsset ? view.assets : view.cables;
      existing
        .filter((record) => !record.deleted && record.categoryCode === result.layer && targets.has(record.siteId))
        .slice(0, result.updated)
        .forEach((record) => {
          const updated = { ...record, updatedAt: at };
          if (isAsset) draft.assets[record.id] = updated as Asset;
          else draft.cables[record.id] = updated as Cable;
          audit(draft, { action: 'imported', entityType: isAsset ? 'asset' : 'cable', entityId: record.id });
        });
    });
    const sum = (key: 'added' | 'updated' | 'unchanged' | 'rejected') => results.reduce((total, result) => total + result[key], 0);
    return addJob(draft, {
      fileNames,
      status: 'Completed',
      added: sum('added'),
      updated: sum('updated'),
      unchanged: sum('unchanged'),
      rejected: sum('rejected'),
      rejectedRows: results.flatMap((result) => result.rejectedRows),
      files: results.map(({ rejectedRows: _rows, ...file }) => file),
    });
  }

  return {
    available: true,
    getSnapshot,
    subscribe(listener) {
      listeners.add(listener);
      if (!detach) detach = storage.onExternalChange(refresh);
      return () => {
        listeners.delete(listener);
        if (!listeners.size && detach) {
          detach();
          detach = null;
        }
      };
    },

    createAsset: (input) =>
      mutate((draft, view) => {
        const asset: Asset = { id: seededId('asset', nextNumber()), ...assetFields(view, input), updatedAt: now().toISOString(), deleted: false };
        draft.assets[asset.id] = asset;
        audit(draft, { action: 'created', entityType: 'asset', entityId: asset.id });
        return asset;
      }),

    updateAsset: (id, input) =>
      mutate((draft, view) => {
        const asset = findAsset(view, id);
        const fields = assetFields(view, input, id);
        // Children stay on the site of their parent, so a parent cannot leave them behind.
        const children = activeChildren(view.assets, id).length;
        if (fields.siteId !== asset.siteId && children) throw new AssetsError('in_use', describeParentBlock(children));
        return save(draft, view, 'asset', asset, { ...asset, ...fields });
      }),

    deleteAsset: (id) =>
      mutate((draft, view) => {
        const asset = findAsset(view, id);
        const children = activeChildren(view.assets, id).length;
        if (children) throw new AssetsError('in_use', describeParentBlock(children));
        setDeleted(draft, 'asset', asset, true);
      }),

    restoreAsset: (id) => mutate((draft, view) => setDeleted(draft, 'asset', findAsset(view, id), false)),

    updateCable: (id, input: CableInput) =>
      mutate((draft, view) => {
        const cable = findCable(view, id);
        if (!input.siteId) throw new AssetsError('validation', ASSET_MESSAGES.noSite);
        if (input.note.length > ASSET_CFG.noteMaxLength) throw new AssetsError('validation', ASSET_MESSAGES.noteTooLong);
        if (input.featureStateCode && !view.featureStates.some((state) => state.code === input.featureStateCode)) throw new AssetsError('validation', ASSET_MESSAGES.noFeatureState);
        const className = input.className ? normalizeText(input.className) : null;
        return save(draft, view, 'cable', cable, { ...cable, className, siteId: input.siteId, featureStateCode: input.featureStateCode, note: input.note.trim() });
      }),

    deleteCable: (id) =>
      mutate((draft, view) => {
        setDeleted(draft, 'cable', findCable(view, id), true);
      }),

    restoreCable: (id) => mutate((draft, view) => setDeleted(draft, 'cable', findCable(view, id), false)),

    createProtection: (input) =>
      mutate((draft, view) => {
        const numbers = view.protections.filter((item) => item.typeCode === input.typeCode).map((item) => Number(item.code.slice(-4)));
        const item: PassiveProtection = {
          id: seededId('protection', nextNumber()),
          code: protectionCode(input.typeCode, Math.max(0, ...numbers) + 1),
          ...protectionFields(view, input),
          addedAt: now().toISOString(),
          addedBy: actor.replace(' (sample)', ''),
          updatedAt: now().toISOString(),
          deleted: false,
        };
        draft.protections.push(item);
        audit(draft, { action: 'created', entityType: 'protection', entityId: item.id });
        return item;
      }, 'install'),

    updateProtection: (id, input) =>
      mutate((draft, view) => {
        const item = findProtection(view, id);
        const next = { ...item, ...protectionFields(view, input) };
        const changes = changedFields(describeProtection(view, item), describeProtection(view, next));
        const moved = item.lat !== next.lat || item.lng !== next.lng || item.cableId !== next.cableId;
        if (!changes && !moved) return item;
        audit(draft, { action: 'updated', entityType: 'protection', entityId: id, ...changes });
        return putProtection(draft, { ...next, updatedAt: now().toISOString() });
      }),

    deleteProtection: (id) =>
      mutate((draft, view) => {
        setProtectionDeleted(draft, findProtection(view, id), true);
      }),

    restoreProtection: (id) => mutate((draft, view) => setProtectionDeleted(draft, findProtection(view, id), false)),

    saveCategory: (code, change) =>
      mutate((draft, view) => {
        const category = view.categories.find((item) => item.code === code);
        if (!category) throw new AssetsError('not_found', ASSET_MESSAGES.noCategory);
        const first = Object.values(validateCategory(view.categories, code, change))[0];
        if (first) throw new AssetsError(first === ASSET_MESSAGES.nameUsed ? 'duplicate' : 'validation', first);
        const next: Category = { ...category, name: normalizeText(change.name), colour: normalizeHex(change.colour) ?? change.colour, icon: change.icon };
        const fields = (item: Category) => ({ Name: item.name, Colour: item.colour, Icon: item.icon });
        const changes = changedFields(fields(category), fields(next));
        if (!changes) return category;
        draft.categories = draft.categories.map((item) => (item.code === code ? next : item));
        audit(draft, { action: 'updated', entityType: 'category', entityId: code, ...changes });
        return next;
      }, 'admin'),

    saveFeatureState: (input, existingCode) =>
      mutate((draft, view) => {
        const previous = view.featureStates.find((state) => state.code === existingCode);
        if (existingCode && !previous) throw new AssetsError('not_found', ASSET_MESSAGES.noFeatureState);
        const first = Object.values(validateFeatureState(view.featureStates, input, existingCode))[0];
        if (first) throw new AssetsError(first === ASSET_MESSAGES.codeDuplicate || first === ASSET_MESSAGES.nameUsed ? 'duplicate' : 'validation', first);
        const next: FeatureState = { code: existingCode ?? input.code.trim().toUpperCase(), name: normalizeText(input.name), order: input.order };
        const fields = (state: FeatureState) => ({ Name: state.name, Order: String(state.order) });
        if (previous) {
          const changes = changedFields(fields(previous), fields(next));
          if (!changes) return previous;
          draft.featureStates = draft.featureStates.map((state) => (state.code === next.code ? next : state));
          audit(draft, { action: 'updated', entityType: 'featureState', entityId: next.code, ...changes });
        } else {
          draft.featureStates.push(next);
          audit(draft, { action: 'created', entityType: 'featureState', entityId: next.code, after: fields(next) });
        }
        return next;
      }, 'admin'),

    deleteFeatureState: (code) =>
      mutate((draft, view) => {
        const state = view.featureStates.find((item) => item.code === code);
        if (!state) throw new AssetsError('not_found', ASSET_MESSAGES.noFeatureState);
        const blocked = featureStateBlock(view, state);
        if (blocked) throw new AssetsError('in_use', blocked);
        draft.featureStates = draft.featureStates.filter((item) => item.code !== code);
        audit(draft, { action: 'deleted', entityType: 'featureState', entityId: code, before: { Name: state.name } });
      }, 'admin'),

    async runImport({ fileNames, sites }) {
      if (!getAssetRegisterPermissions(role).canAdmin) throw new AssetsError('forbidden', ASSET_MESSAGES.forbidden);
      if (!fileNames.length || siteCodesOf(fileNames).some((code) => !sites[code])) throw new AssetsError('validation', ASSET_MESSAGES.noImportSite);
      if (failure === 'fail') {
        // The failed attempt is recorded, and nothing else is written.
        failure = 'none';
        await wait();
        write((draft) => addJob(draft, { fileNames, status: 'Failed', ...emptyCounts }));
        throw new AssetsError('failure', ASSET_MESSAGES.importFailed);
      }
      return mutate((draft, view) => applyImport(draft, view, fileNames, sites), 'admin');
    },

    cancelImport: (fileNames) => mutate((draft) => addJob(draft, { fileNames, status: 'Cancelled', ...emptyCounts }), 'admin'),

    async simulateRead() {
      await wait();
      if (failure === 'fail') {
        failure = 'none';
        throw new AssetsError('failure', ASSET_MESSAGES.loadFailure);
      }
    },
    setRole(nextRole, actorName) {
      role = nextRole;
      actor = actorName;
    },
    resetToSeed() {
      const revision = current().revision;
      const seed = buildAssetsSeed(base(), now());
      seed.revision = revision + 1;
      storage.write(JSON.stringify(seed));
      failure = 'none';
      replaceDocument(seed);
    },
    injectFailure(kind) {
      failure = kind;
    },
  };
}

/** An isolated adapter on memory storage, for tests and self checks. */
export function createMemoryAssetsAdapter(options: Omit<LocalAssetsOptions, 'storage'> = {}): AssetsApi {
  return createLocalAssetsAdapter({ storage: createMemoryTextStorage(ASSETS_STORAGE_KEY), latencyMs: 0, ...options });
}
