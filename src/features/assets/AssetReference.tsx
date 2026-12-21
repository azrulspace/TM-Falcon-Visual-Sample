import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { useAsset, useAssetPermissions } from './hooks';
import { assetPath } from './paths';

const link = 'rounded font-mono font-medium text-link hover:text-link-hover hover:underline focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary';

/**
 * A mention of an asset on another page: its code linking to the asset detail, or "Deleted asset"
 * with a Restore link for editors. Ids the register does not hold show the fallback.
 */
export function AssetReference({ assetId, className, fallback }: { assetId: string; className?: string; fallback: ReactNode }) {
  const asset = useAsset(assetId);
  const { canEdit } = useAssetPermissions();
  if (!asset) return <>{fallback}</>;
  if (asset.deleted) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs" onClick={(event) => event.stopPropagation()}>
        <span className="text-muted-foreground">Deleted asset</span>
        {canEdit && (
          <Link to={assetPath(asset.id)} className={link} aria-label={`Restore ${asset.code}`}>
            Restore
          </Link>
        )}
      </span>
    );
  }
  return (
    <Link to={assetPath(asset.id)} onClick={(event) => event.stopPropagation()} className={cn(link, className)} title={`Asset ${asset.code}`}>
      {asset.code}
    </Link>
  );
}
