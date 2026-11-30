import React from 'react';
import { Link } from 'react-router-dom';
import { AssetReference } from '@/features/assets/AssetReference';
import { useAsset } from '@/features/assets/hooks';
import { formatId, cn } from '@/lib/utils';

export interface AssetChipProps {
  assetId: string | null | undefined;
  className?: string;
  type?: string;
}

const chip = 'inline-flex items-center gap-1 h-6 px-2 rounded-md bg-muted/60 hover:bg-muted border border-border/80 text-foreground hover:text-primary transition-colors font-mono text-xs font-medium cursor-pointer';

/** Linked mono chip that opens an asset, pole or cable span. */
export const AssetChip: React.FC<AssetChipProps> = ({
  assetId,
  className,
  type,
}) => {
  const asset = useAsset(assetId ?? undefined);
  if (!assetId) return <span className="text-muted-foreground font-mono text-xs">—</span>;
  // Assets held by the register show their code and open the asset detail.
  if (asset) return <AssetReference assetId={asset.id} className={cn(chip, className)} fallback={null} />;

  const isSpan =
    (type && type.toLowerCase().includes('span')) || /^cbl[-_]/i.test(assetId) || /span/i.test(assetId);
  const isLegacyUnderscoreSystem = /^(AST|CBL)_\d+$/i.test(assetId);
  const label = isLegacyUnderscoreSystem ? formatId(assetId) : assetId;
  const href = isSpan
    ? `/assets/cable-spans?selected=${encodeURIComponent(label)}`
    : `/assets/poles/${encodeURIComponent(label)}`;

  return (
    <Link
      to={href}
      onClick={(e) => e.stopPropagation()}
      className={cn(chip, className)}
      title={type ? `${type}: ${label}` : `Asset ${label}`}
    >
      <span>{label}</span>
    </Link>
  );
};
