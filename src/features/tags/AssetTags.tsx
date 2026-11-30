import { AssetHistoryCard } from './asset/AssetHistoryCard';
import { AssetRiskCard } from './asset/AssetRiskCard';
import { AssetTagsCard } from './asset/AssetTagsCard';
import { tagsPreview } from './store';

/** Tags, risk and their history for one asset, shown on the asset detail page. */
export function AssetTags({ asset }: { asset: string }) {
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <AssetTagsCard assetId={asset} />
        <AssetRiskCard assetId={asset} />
      </div>
      {tagsPreview && <AssetHistoryCard key={asset} assetId={asset} />}
    </div>
  );
}
