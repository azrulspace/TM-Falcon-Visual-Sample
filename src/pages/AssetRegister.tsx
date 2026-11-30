import { useCallback, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Boxes, Plus, ShieldAlert, Tags, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { AssetBulkBar } from '@/features/assets/AssetBulkBar';
import { assetDeleteTarget } from '@/features/assets/actions';
import { ASSET_CATEGORY_CODES } from '@/features/assets/config';
import { assetsApi, useAssetPermissions, useAssets } from '@/features/assets/hooks';
import { SelectFilter } from '@/features/assets/ListControls';
import { assetPath } from '@/features/assets/paths';
import { RegisterList, type RegisterColumn } from '@/features/assets/RegisterList';
import type { ListQuery } from '@/features/assets/rules';
import type { Asset } from '@/features/assets/types';
import { AddAssetTagsDialog } from '@/features/tags/asset/AssetTagsCard';
import { RiskReviewDialog } from '@/features/tags/asset/AssetRiskCard';
import { AssetRiskBadge } from '@/features/tags/asset/AssetRiskBadge';
import { AssetTagCell } from '@/features/tags/TagCell';
import { BulkTagsDialog } from '@/features/tags/asset/BulkTagsDialog';
import { useCan, useTags } from '@/features/tags/hooks';
import { resolveUrlTagIds } from '@/features/tags/rules';
import { tagsApi, tagsPreview } from '@/features/tags/store';
import { TagFilter, TagFilterChips, UnknownTagsNotice } from '@/features/tags/TagFilter';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';

const restore = (asset: Asset) => assetsApi.restoreAsset(asset.id);

const TAG_COLUMNS: RegisterColumn<Asset>[] = [
  { key: 'tags', label: 'Tags', sort: 'tags', className: 'w-[216px]', render: (asset) => <AssetTagCell assetId={asset.id} /> },
  { key: 'risk', label: 'Risk', render: (asset) => <AssetRiskBadge assetId={asset.id} /> },
];

const RISK_OPTIONS = [
  { value: '', label: 'All risk levels' },
  { value: 'Low', label: 'Low' },
  { value: 'Medium', label: 'Medium' },
  { value: 'High', label: 'High' },
  { value: 'none', label: 'Not reviewed' },
];

/** The Asset tab: RT, FDC and FDP records with their site, feature state, tags and risk. */
export default function AssetRegister() {
  const { canEdit } = useAssetPermissions();
  const canTag = useCan('tags.edit') && tagsApi.available;
  const canReview = useCan('risk.review') && tagsApi.available;
  const { doc } = useTags();
  const { isTablet } = useUiMode();
  const navigate = useNavigate();
  const [tagging, setTagging] = useState<string | null>(null);
  const [reviewing, setReviewing] = useState<string | null>(null);
  const [reviewTarget, setReviewTarget] = useState('');
  const [bulk, setBulk] = useState<{ operation: 'add' | 'remove'; assets: string[] } | null>(null);
  const edit = useCallback((asset: Asset) => navigate(`${assetPath(asset.id)}/edit`), [navigate]);

  const rowMenu = useCallback(
    (asset: Asset) => {
      const item = cn('cursor-pointer gap-2', isTablet && 'min-h-[44px] text-sm');
      return (
        <>
          {canTag && (
            <DropdownMenuItem className={item} onClick={() => setTagging(asset.id)}>
              <Tags className="size-3.5 text-muted-foreground" />
              Add tags
            </DropdownMenuItem>
          )}
          {canReview && (
            <DropdownMenuItem
              className={item}
              onClick={() => {
                setReviewTarget(asset.id);
                setReviewing(asset.id);
              }}
            >
              <ShieldAlert className="size-3.5 text-muted-foreground" />
              Review risk
            </DropdownMenuItem>
          )}
        </>
      );
    },
    [canTag, canReview, isTablet],
  );

  const filters = useMemo(
    () =>
      tagsPreview
        ? (query: ListQuery, update: (patch: Partial<ListQuery>) => void) => (
            <>
              <TagFilter
                place="Asset"
                selected={resolveUrlTagIds(doc, query.tags).valid}
                onChange={(tags) => update({ tags })}
                match={query.tagMatch}
                onMatchChange={(tagMatch) => update({ tagMatch })}
              />
              <SelectFilter label="Risk" value={query.risk} onChange={(risk) => update({ risk: risk as ListQuery['risk'] })} options={RISK_OPTIONS} />
            </>
          )
        : undefined,
    [doc],
  );

  const notices = (query: ListQuery, update: (patch: Partial<ListQuery>) => void) => {
    const resolved = resolveUrlTagIds(doc, query.tags);
    return (
      <>
        <UnknownTagsNotice show={resolved.ignored.length > 0} />
        <TagFilterChips selected={resolved.valid} onChange={(tags) => update({ tags })} match={query.tagMatch} />
        {query.tagged && (
          <span className="inline-flex h-7 items-center gap-1 rounded-full border border-primary bg-primary/10 pl-2.5 pr-1.5 text-xs font-medium text-primary">
            Has any tag
            <button type="button" aria-label="Remove has any tag filter" onClick={() => update({ tagged: false })} className="flex size-4 items-center justify-center rounded-full hover:bg-primary/15">
              <X className="size-3" />
            </button>
          </span>
        )}
      </>
    );
  };

  return (
    <>
      <RegisterList
        tab="asset"
        intro="RT, FDC and FDP on each site, with their location."
        noun={['asset', 'assets']}
        icon={Boxes}
        categoryCodes={ASSET_CATEGORY_CODES}
        useRows={useAssets}
        pathOf={assetPath}
        onEdit={edit}
        deleteTarget={assetDeleteTarget}
        restore={restore}
        stateFilter
        trailingColumns={tagsPreview ? TAG_COLUMNS : undefined}
        filters={filters}
        notices={notices}
        rowMenu={rowMenu}
        bulk={
          canTag
            ? ({ ids, total, selectAll, clear }) => (
                <AssetBulkBar
                  selected={ids.length}
                  total={total}
                  onSelectAll={selectAll}
                  onAddTag={() => setBulk({ operation: 'add', assets: ids })}
                  onRemoveTag={() => setBulk({ operation: 'remove', assets: ids })}
                  onClear={clear}
                />
              )
            : undefined
        }
        action={
          canEdit && (
            <Button size="sm" className={cn('gap-1.5 font-semibold', isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs')} onClick={() => navigate('/assets/new')}>
              <Plus className="size-3.5" />
              Add asset
            </Button>
          )
        }
      />
      <AddAssetTagsDialog nameAsset assetId={tagging ?? ''} open={tagging !== null} onOpenChange={(open) => !open && setTagging(null)} />
      <RiskReviewDialog assetId={reviewTarget} open={reviewing !== null} onClose={() => setReviewing(null)} />
      <BulkTagsDialog open={bulk !== null} operation={bulk?.operation ?? 'add'} assets={bulk?.assets ?? []} onClose={() => setBulk(null)} />
    </>
  );
}
