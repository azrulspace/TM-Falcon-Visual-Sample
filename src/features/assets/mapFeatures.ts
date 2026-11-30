/** Asset Maps features built from the register, so the map shows the same records as the lists. */
import type { AssetMapFeature, CableMapFeature, PointAssetMapFeature } from '../../data/assetMapData.ts';
import type { CableTypeCode, PointAssetCode } from '../../components/map/mapConfig.ts';
import { cableLine, lineLengthM } from './geometry.ts';
import { assetPath, cablePath, rollerPath } from './paths.ts';
import { stateLabel } from './rules.ts';
import type { AssetsSnapshot, Cable } from './types.ts';

type SiteName = (id: string) => string;
type SiteCentre = (id: string) => { lat: number; lng: number } | undefined;

const categoryLabel = (snapshot: AssetsSnapshot, code: string) => `${code} \u00b7 ${snapshot.categories.find((category) => category.code === code)?.name ?? code}`;

function assetFeatures(snapshot: AssetsSnapshot, siteName: SiteName): PointAssetMapFeature[] {
  return snapshot.assets
    .filter((asset) => !asset.deleted)
    .map((asset) => ({
      id: asset.id,
      kind: 'asset',
      assetType: asset.categoryCode as PointAssetCode,
      code: asset.code,
      name: asset.name,
      category: categoryLabel(snapshot, asset.categoryCode),
      featureState: stateLabel(snapshot.featureStates, asset.featureStateCode),
      site: siteName(asset.siteId),
      hasLocation: true,
      coordinates: { lat: asset.lat, lng: asset.lng },
      detailRoute: assetPath(asset.id),
    }));
}

/** A line never changes, so it is drawn once per cable. */
const lines = new Map<string, { path: Array<[number, number]>; length: number }>();

function drawn(cable: Cable, siteCentre: SiteCentre) {
  let line = lines.get(cable.id);
  if (!line) {
    const path = cableLine(cable, siteCentre(cable.homeSiteId) ?? siteCentre(cable.siteId) ?? { lat: 2.92239, lng: 101.45717 });
    lines.set(cable.id, (line = { path, length: cable.lengthM ?? lineLengthM(path) }));
  }
  return line;
}

function cableFeatures(snapshot: AssetsSnapshot, siteName: SiteName, siteCentre: SiteCentre): CableMapFeature[] {
  return snapshot.cables
    .filter((cable) => !cable.deleted)
    .map((cable) => {
      const line = drawn(cable, siteCentre);
      return {
        id: cable.id,
        kind: 'cable',
        cableType: cable.categoryCode as CableTypeCode,
        code: cable.code,
        name: cable.name,
        category: categoryLabel(snapshot, cable.categoryCode),
        featureState: stateLabel(snapshot.featureStates, cable.featureStateCode),
        site: siteName(cable.siteId),
        hasLocation: true,
        path: line.path,
        lengthMeters: line.length,
        detailRoute: cablePath(cable.id),
      };
    });
}

/** Active passive protection, on the rollers layer. */
export function rollerFeatures(snapshot: AssetsSnapshot, siteName: SiteName): PointAssetMapFeature[] {
  return snapshot.protections
    .filter((item) => !item.deleted)
    .map((item) => ({
      id: item.code,
      kind: 'asset',
      assetType: 'ROL',
      code: item.code,
      name: item.code,
      category: categoryLabel(snapshot, item.typeCode),
      featureState: 'Not set',
      site: siteName(item.siteId),
      hasLocation: true,
      coordinates: { lat: item.lat, lng: item.lng },
      parentCableCode: snapshot.cableById.get(item.cableId)?.code ?? item.spanLabel,
      parentCableType: 'FDCBL',
      detailRoute: `${rollerPath(item.id)}/edit`,
    }));
}

/** Swaps the sample assets, cables and rollers of the map for the register records. Devices and events stay. */
export function withRegisterFeatures(features: AssetMapFeature[], snapshot: AssetsSnapshot, siteName: SiteName, siteCentre: SiteCentre): AssetMapFeature[] {
  return [
    ...assetFeatures(snapshot, siteName),
    ...rollerFeatures(snapshot, siteName),
    ...cableFeatures(snapshot, siteName, siteCentre),
    ...features.filter((feature) => feature.kind !== 'asset' && feature.kind !== 'cable'),
  ];
}
