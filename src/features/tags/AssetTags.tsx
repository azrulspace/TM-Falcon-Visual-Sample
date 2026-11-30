import { AssetRiskCard } from './asset/AssetRiskCard';
import { AssetTagsCard } from './asset/AssetTagsCard';

/** Tags and risk for one asset, shown on the asset detail page. */
export function AssetTags({ asset }: { asset: string }) {
  return (
    <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
      <AssetTagsCard assetId={asset} />
      <AssetRiskCard assetId={asset} />
    </div>
  );
}
