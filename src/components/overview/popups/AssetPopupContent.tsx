import React from 'react';
import type { ResolvedEntity } from '@/lib/selection';
import { stagingAssets } from '@/data/overviewStagingFixtures';

export interface AssetPopupContentProps {
  entity: ResolvedEntity;
}

export const AssetPopupContent: React.FC<AssetPopupContentProps> = ({ entity }) => {
  const stagingAsset = stagingAssets.find(
    (a) => a.code === entity.id || a.id === entity.id || a.code === entity.rawId
  );

  const code = stagingAsset?.code || entity.data?.code || entity.id;
  const name = stagingAsset?.name || entity.data?.name || code;
  const category =
    stagingAsset?.category ||
    entity.data?.category ||
    (code.startsWith('TPG_C') ? 'FDC · Fiber Distribution Cabinet' : 'RT · Remote Terminal');
  const featureState =
    stagingAsset?.featureState || entity.data?.featureState || 'As-Built / In Service';
  const site = stagingAsset?.site || entity.data?.site || entity.site || 'Teluk Panglima Garang';

  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-3 text-xs" data-testid="asset-popup-content">
      <div className="min-w-0">
        <span className="text-[11px] text-muted-foreground block mb-0.5">Code</span>
        <span className="font-mono text-xs font-medium text-foreground break-all">{code}</span>
      </div>

      <div className="min-w-0">
        <span className="text-[11px] text-muted-foreground block mb-0.5">Name</span>
        <span className="font-mono text-xs font-medium text-foreground break-all">{name}</span>
      </div>

      <div className="min-w-0">
        <span className="text-[11px] text-muted-foreground block mb-0.5">Category</span>
        <span className="text-xs font-medium text-foreground leading-snug block">{category}</span>
      </div>

      <div className="min-w-0">
        <span className="text-[11px] text-muted-foreground block mb-0.5">Feature state</span>
        <span className="text-xs font-medium text-foreground leading-snug block">
          {featureState}
        </span>
      </div>

      <div className="col-span-2 min-w-0 pt-1">
        <span className="text-[11px] text-muted-foreground block mb-0.5">Site</span>
        <span className="text-xs font-medium text-foreground block">{site}</span>
      </div>
    </div>
  );
};
