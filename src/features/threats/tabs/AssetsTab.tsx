import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { InlineNote } from '@/components/common/InlineNote';
import { CategoryBadge } from '@/features/assets/CategoryBadge';
import { useFeatureStates, useSiteLabel } from '@/features/assets/hooks';
import { assetPath } from '@/features/assets/paths';
import { useAssetsSnapshot } from '@/features/assets/store';
import { EMPTY_VALUE } from '@/lib/utils';
import { THREAT_MESSAGES } from '../config';
import { ThreatEmptyState } from '../ThreatEmptyState';
import type { ThreatDefinition } from '../types';
import { ROW, TD, TH } from './table';

const LIMIT = 50;

/**
 * Assets tab (TFV 357). Assets stay shared inventory. A detection links to a device and a device
 * belongs to a site, so this lists the assets in the sites this threat's devices monitor.
 */
export function AssetsTab({ threat, siteIds }: { threat: ThreatDefinition; siteIds: string[] }) {
  const navigate = useNavigate();
  const { assets } = useAssetsSnapshot();
  const site = useSiteLabel();
  const { label } = useFeatureStates();
  const rows = useMemo(() => assets.filter((asset) => !asset.deleted && siteIds.includes(asset.siteId)).sort((a, b) => a.code.localeCompare(b.code)), [assets, siteIds]);

  const note = (
    <InlineNote variant="neutral" compact>
      Devices belong to a site, not an asset. This list shows the assets in the {siteIds.length === 1 ? 'site' : `${siteIds.length} sites`} where {threat.name.toLowerCase()} devices are installed.
    </InlineNote>
  );
  if (!rows.length)
    return (
      <div className="flex flex-col gap-3">
        {note}
        <ThreatEmptyState title="No assets" message={THREAT_MESSAGES.noAssets} />
      </div>
    );

  return (
    <div className="flex flex-col gap-3">
      {note}
      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-xs">
            <thead className="border-b border-border bg-muted">
              <tr>
                <th className={TH}>Asset</th>
                <th className={TH}>Name</th>
                <th className={TH}>Category</th>
                <th className={TH}>Site</th>
                <th className={TH}>State</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.slice(0, LIMIT).map((asset) => (
                <tr key={asset.id} className={ROW} onClick={() => navigate(assetPath(asset.id))}>
                  <td className={TD}>
                    <Link to={assetPath(asset.id)} onClick={(e) => e.stopPropagation()} className="font-mono font-semibold text-primary hover:underline">
                      {asset.code}
                    </Link>
                  </td>
                  <td className={`${TD} text-foreground`}>{asset.name || EMPTY_VALUE}</td>
                  <td className={TD}>
                    <CategoryBadge code={asset.categoryCode} />
                  </td>
                  <td className={`${TD} text-foreground`}>{site(asset.siteId)}</td>
                  <td className={`${TD} text-muted-foreground`}>{label(asset.featureStateCode)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between border-t border-border px-4 py-2.5 text-xs text-muted-foreground">
          <span>
            Showing {Math.min(LIMIT, rows.length)} of {rows.length} assets
          </span>
          <Link to="/assets" className="font-medium text-primary hover:underline">
            Open the asset register
          </Link>
        </div>
      </div>
    </div>
  );
}
