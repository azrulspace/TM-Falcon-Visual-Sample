/** Asset Maps features built from the register, so the map shows the same records as the lists. */
import type { AssetMapFeature, PointAssetMapFeature } from '../../data/assetMapData.ts';
import { rollerPath } from './paths.ts';
import type { AssetsSnapshot } from './types.ts';

type SiteName = (id: string) => string;

const categoryLabel = (snapshot: AssetsSnapshot, code: string) => `${code} · ${snapshot.categories.find((category) => category.code === code)?.name ?? code}`;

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

/** Swaps the sample rollers of the map for the register records. */
export function withRegisterFeatures(features: AssetMapFeature[], snapshot: AssetsSnapshot, siteName: SiteName): AssetMapFeature[] {
  return [...features.filter((feature) => !(feature.kind === 'asset' && feature.assetType === 'ROL')), ...rollerFeatures(snapshot, siteName)];
}
