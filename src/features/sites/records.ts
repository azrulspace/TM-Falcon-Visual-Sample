/**
 * The mock records that belong to sites. The register holds the counts; this index says
 * which poles, spans, devices, map assets and events carry which site id.
 */
import { initialCableSpans, initialPoles } from '../../data/poles.ts';
import { INITIAL_DEVICES_REGISTRY } from '../../data/devicesRegistry.ts';
import { getStagingAssetMapFeatures } from '../../data/assetMapData.ts';
import { events } from '../../data/events.ts';
import { UNASSIGNED_SITE_ID } from './config.ts';
import { buildSitesSeed } from './seed.ts';
import type { SiteRecordKind } from './types.ts';

export interface SiteRecordIndex {
  records: Array<{ kind: SiteRecordKind; id: string; siteId: string }>;
  events: Array<{ id: string; siteId: string }>;
}

export function recordKey(kind: SiteRecordKind, id: string): string {
  return `${kind}:${id}`;
}

export function buildRecordIndex(): SiteRecordIndex {
  const idByName = new Map(buildSitesSeed().sites.map((site) => [site.name, site.id]));
  return {
    records: [
      ...initialPoles.map((pole) => ({ kind: 'asset' as const, id: pole.identifier, siteId: pole.siteId })),
      ...getStagingAssetMapFeatures().flatMap((feature) =>
        feature.kind === 'asset' ? [{ kind: 'asset' as const, id: feature.code, siteId: idByName.get(feature.site) ?? UNASSIGNED_SITE_ID }] : [],
      ),
      ...initialCableSpans.map((span) => ({ kind: 'cable' as const, id: span.identifier, siteId: span.siteId })),
      ...INITIAL_DEVICES_REGISTRY.map((device) => ({
        kind: 'device' as const,
        id: device.identifier,
        siteId: device.siteName ? (device.siteId ?? idByName.get(device.siteName) ?? UNASSIGNED_SITE_ID) : UNASSIGNED_SITE_ID,
      })),
    ],
    events: events.map((event) => ({ id: event.id, siteId: event.siteId ?? UNASSIGNED_SITE_ID })),
  };
}
