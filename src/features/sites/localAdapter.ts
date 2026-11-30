/**
 * Local implementation of SitesApi (Sites run, section 2 item 7). Same pattern as the tags
 * adapter: one JSON document, atomic writes, simulated latency, failure and conflict injection.
 */
import { SITE_CFG, SITE_MESSAGES, SITES_SCHEMA_VERSION, SITES_STORAGE_KEY } from './config.ts';
import { runSiteChecks } from './siteChecks.ts';
import {
  SitesError,
  averageCentre,
  canManageSites,
  describeSiteInUse,
  formatSiteCoordinates,
  holdsRecords,
  normalizeSiteName,
  recordSiteId,
  siteNameKey,
  sortSites,
  validateLatitude,
  validateLongitude,
  validateSiteName,
} from './rules.ts';
import { buildSitesSeed } from './seed.ts';
import type { SiteRecordIndex } from './records.ts';
import { createMemoryTextStorage, type TextStorage } from '../../lib/jsonStorage.ts';
import type { UserRole } from '../../lib/permissions.ts';
import type { Site, SiteAudit, SiteFailureKind, SiteInput, SiteRecordKind, SitesApi, SitesDocument } from './types.ts';

export interface LocalSitesOptions {
  storage: TextStorage;
  records: SiteRecordIndex;
  /** Ids of assets with at least one tag. Leave out when there is no tag layer. */
  taggedAssetIds?: () => string[];
  /** Live counts of a site from the asset register. They replace the counts held in the document. */
  recordCounts?: (siteId: string) => { assets: number; cables: number; taggedAssets: number } | undefined;
  now?: () => Date;
  latencyMs?: number;
}

const STAT_KEY: Record<SiteRecordKind, 'devices' | 'assets' | 'cables'> = { device: 'devices', asset: 'assets', cable: 'cables' };

export function parseSitesDocument(text: string | null): SitesDocument | null {
  if (text === null) return null;
  try {
    const value = JSON.parse(text) as Partial<SitesDocument>;
    if (value.schemaVersion !== SITES_SCHEMA_VERSION || !Array.isArray(value.sites) || !Array.isArray(value.audit) || !value.recordSites) return null;
    return value as SitesDocument;
  } catch {
    return null;
  }
}

const sleep = (ms: number) => (ms > 0 ? new Promise<void>((resolve) => setTimeout(resolve, ms)) : Promise.resolve());
const describeSite = (site: Site) => `${site.name}, ${formatSiteCoordinates(site)}`;
const describeGrouping = (site: Site) => `${site.groupingDistanceM} m, ${site.relatedWindowMin} min`;

export function createLocalSitesAdapter(options: LocalSitesOptions): SitesApi {
  const { storage, records } = options;
  const now = options.now ?? (() => new Date());
  const latency = options.latencyMs ?? SITE_CFG.simulatedLatencyMs;
  let failure: SiteFailureKind = 'none';
  let role: UserRole = 'Admin';
  let actor = 'Admin (sample)';
  let counter = 0;
  const listeners = new Set<() => void>();
  let detach: (() => void) | null = null;
  const nextId = (prefix: string) => `${prefix}_${now().getTime().toString(36)}_${(counter++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

  function load(): SitesDocument {
    const stored = parseSitesDocument(storage.read());
    if (stored) return stored;
    // Missing, broken or older data falls back to the seed.
    const seed = buildSitesSeed(now());
    try {
      storage.write(JSON.stringify(seed));
    } catch {
      /* Without storage the changes last until reload. */
    }
    return seed;
  }

  let doc = load();
  const notify = () => listeners.forEach((listener) => listener());

  function refresh() {
    const stored = parseSitesDocument(storage.read());
    if (stored && stored.revision !== doc.revision) {
      doc = stored;
      notify();
    }
  }

  function commit(next: SitesDocument) {
    next.revision = doc.revision + 1;
    next.lastWriteAt = now().toISOString();
    storage.write(JSON.stringify(next));
    doc = next;
    notify();
  }

  async function mutate<T>(change: (draft: SitesDocument) => T, { conflict = SITE_MESSAGES.conflict as string, restricted = true } = {}): Promise<T> {
    if (restricted && !canManageSites(role)) throw new SitesError('forbidden', SITE_MESSAGES.forbidden);
    await sleep(failure === 'slow' ? SITE_CFG.slowNetworkLatencyMs : latency);
    if (failure === 'fail') {
      failure = 'none';
      throw new SitesError('failure', SITE_MESSAGES.failure);
    }
    if (failure === 'conflict') {
      failure = 'none';
      throw new SitesError('conflict', conflict);
    }
    const stored = parseSitesDocument(storage.read());
    if (stored && stored.revision > doc.revision) {
      doc = stored;
      notify();
      throw new SitesError('conflict', conflict);
    }
    const draft: SitesDocument = { ...doc, sites: [...doc.sites], audit: [...doc.audit], recordSites: { ...doc.recordSites } };
    const result = change(draft);
    commit(draft);
    return result;
  }

  /** Asset and cable counts come from the register when there is one. */
  function liveStats(siteId: string, baseline: Site['baselineStats']): Site['baselineStats'] {
    const live = options.recordCounts?.(siteId);
    return live ? { ...baseline, assets: live.assets, cables: live.cables } : baseline;
  }

  function editable(draft: SitesDocument, id: string): Site {
    const site = draft.sites.find((item) => item.id === id);
    if (!site) throw new SitesError('not_found', SITE_MESSAGES.unknownSite);
    if (site.isSystem) throw new SitesError('forbidden', SITE_MESSAGES.systemSite);
    return site;
  }

  function checkInput(draft: SitesDocument, input: SiteInput, exceptId?: string) {
    const nameError = validateSiteName(draft.sites, input.name, exceptId);
    if (nameError) throw new SitesError(nameError === SITE_MESSAGES.nameDuplicate ? 'duplicate' : 'validation', nameError);
    const coordinateError = validateLatitude(input.lat) ?? validateLongitude(input.lng);
    if (coordinateError) throw new SitesError('validation', coordinateError);
    return normalizeSiteName(input.name);
  }

  function audit(draft: SitesDocument, entry: Omit<SiteAudit, 'id' | 'at' | 'actor'>) {
    draft.audit.unshift({ id: nextId('site_audit'), at: now().toISOString(), actor, ...entry });
  }

  function replace(draft: SitesDocument, site: Site, patch: Partial<Site>): Site {
    const next = { ...site, ...patch, updatedAt: now().toISOString() };
    draft.sites = draft.sites.map((item) => (item.id === site.id ? next : item));
    return next;
  }

  function buildSite(draft: SitesDocument, input: SiteInput): Site {
    const name = checkInput(draft, input);
    const at = now().toISOString();
    const site: Site = {
      id: nextId('site'),
      name,
      nameKey: siteNameKey(name),
      lat: input.lat,
      lng: input.lng,
      isSystem: false,
      groupingDistanceM: SITE_CFG.groupingDistanceDefault,
      relatedWindowMin: SITE_CFG.relatedWindowDefault,
      createdAt: at,
      updatedAt: at,
      baselineStats: { devices: 0, assets: 0, cables: 0 },
    };
    draft.sites.push(site);
    audit(draft, { action: 'site.created', siteId: site.id, after: describeSite(site) });
    return site;
  }

  return {
    available: true,
    listSites: () => sortSites(doc.sites, 'name', 'asc'),
    getSite: (id) => doc.sites.find((site) => site.id === id),

    createSite: (input) => mutate((draft) => buildSite(draft, input), { conflict: SITE_MESSAGES.createConflict }),

    updateSite: (id, input) =>
      mutate((draft) => {
        const site = editable(draft, id);
        const name = checkInput(draft, input, id);
        if (name === site.name && input.lat === site.lat && input.lng === site.lng) return site;
        const next = replace(draft, site, { name, nameKey: siteNameKey(name), lat: input.lat, lng: input.lng });
        audit(draft, { action: 'site.updated', siteId: id, before: describeSite(site), after: describeSite(next) });
        return next;
      }),

    updateGrouping: (id, distanceM, windowMin) =>
      mutate((draft) => {
        const site = editable(draft, id);
        const whole = (value: number, min: number, max: number) => Number.isInteger(value) && value >= min && value <= max;
        if (!whole(distanceM, SITE_CFG.groupingDistanceMin, SITE_CFG.groupingDistanceMax)) throw new SitesError('validation', SITE_MESSAGES.distance);
        if (!whole(windowMin, SITE_CFG.relatedWindowMin, SITE_CFG.relatedWindowMax)) throw new SitesError('validation', SITE_MESSAGES.window);
        if (distanceM === site.groupingDistanceM && windowMin === site.relatedWindowMin) return site;
        const next = replace(draft, site, { groupingDistanceM: distanceM, relatedWindowMin: windowMin });
        audit(draft, { action: 'site.grouping.updated', siteId: id, before: describeGrouping(site), after: describeGrouping(next) });
        return next;
      }),

    deleteSite: (id) =>
      mutate((draft) => {
        const site = editable(draft, id);
        const stats = liveStats(site.id, site.baselineStats);
        if (holdsRecords(stats)) throw new SitesError('in_use', describeSiteInUse(site.name, stats));
        draft.sites = draft.sites.filter((item) => item.id !== id);
        audit(draft, { action: 'site.deleted', siteId: id, before: describeSite(site) });
      }),

    getSiteUsage(id) {
      const stats = liveStats(id, doc.sites.find((site) => site.id === id)?.baselineStats ?? { devices: 0, assets: 0, cables: 0 });
      const live = options.recordCounts?.(id);
      const tagged = new Set(options.taggedAssetIds?.() ?? []);
      return {
        ...stats,
        events: records.events.filter((event) => event.siteId === id).length,
        taggedAssets: live?.taggedAssets ?? records.records.filter((record) => record.kind === 'asset' && tagged.has(record.id) && recordSiteId(doc, 'asset', record.id, record.siteId) === id).length,
      };
    },

    listSiteAudit: (id) => doc.audit.filter((entry) => entry.siteId === id),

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
    getSnapshot: () => doc,

    async simulateRead() {
      await sleep(failure === 'slow' ? SITE_CFG.slowNetworkLatencyMs : latency);
      if (failure === 'fail') {
        failure = 'none';
        throw new SitesError('failure', 'Unable to load sites. Try again.');
      }
    },
    setRole(nextRole, actorName) {
      role = nextRole;
      actor = actorName;
    },
    resetToSeed() {
      const seed = buildSitesSeed(now());
      seed.revision = doc.revision + 1;
      storage.write(JSON.stringify(seed));
      doc = seed;
      failure = 'none';
      notify();
    },
    injectFailure(kind) {
      failure = kind;
    },
    addEmptyDemoSite: () =>
      mutate(
        (draft) => {
          let index = 1;
          const nameFor = () => (index === 1 ? 'Empty demo site' : `Empty demo site ${index}`);
          while (draft.sites.some((site) => site.nameKey === siteNameKey(nameFor()))) index += 1;
          return buildSite(draft, { name: nameFor(), ...averageCentre(draft.sites) });
        },
        { restricted: false },
      ),
    runSiteChecks: () =>
      // Every row starts from the seed, so results do not depend on the demo data.
      runSiteChecks((checkOptions) =>
        createLocalSitesAdapter({
          storage: checkOptions?.storage ?? createMemoryTextStorage(SITES_STORAGE_KEY),
          records,
          taggedAssetIds: checkOptions?.tagged,
          now,
          latencyMs: 0,
        }),
      ),
    moveRecord: ({ kind, fromSiteId, toSiteId, recordId }) =>
      mutate(
        (draft) => {
          const from = draft.sites.find((site) => site.id === fromSiteId);
          const to = draft.sites.find((site) => site.id === toSiteId);
          if (!from || !to) throw new SitesError('not_found', SITE_MESSAGES.unknownSite);
          if (from.id === to.id) throw new SitesError('validation', 'Choose two different sites.');
          const stat = STAT_KEY[kind];
          if (from.baselineStats[stat] < 1) throw new SitesError('validation', `${from.name} has no ${stat} to move.`);
          if (recordId) {
            const record = records.records.find((item) => item.kind === kind && item.id === recordId);
            if (!record || recordSiteId(draft, kind, recordId, record.siteId) !== from.id) throw new SitesError('validation', `${recordId} is not on ${from.name}.`);
            draft.recordSites[`${kind}:${recordId}`] = to.id;
          }
          replace(draft, from, { baselineStats: { ...from.baselineStats, [stat]: from.baselineStats[stat] - 1 } });
          replace(draft, to, { baselineStats: { ...to.baselineStats, [stat]: to.baselineStats[stat] + 1 } });
        },
        { restricted: false },
      ),
  };
}
