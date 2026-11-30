import { Link, useNavigate, useParams } from 'react-router-dom';
import { assetDeleteTarget } from '@/features/assets/actions';
import { ASSET_CFG, ASSET_MESSAGES, TAGGABLE_KINDS } from '@/features/assets/config';
import { assetsApi, useAsset, useCategories, useFeatureStates, useSiteLabel } from '@/features/assets/hooks';
import { assetPath } from '@/features/assets/paths';
import { DetailCard, NotSet, RecordPage } from '@/features/assets/RecordPage';
import type { Asset } from '@/features/assets/types';
import { AssetRiskCard } from '@/features/tags/asset/AssetRiskCard';
import { AssetTagsCard } from '@/features/tags/asset/AssetTagsCard';
import { AssetTagSummary } from '@/features/tags/asset/AssetTagSummary';
import { formatEventDate } from '@/lib/dateTime';

function AssetDetails({ asset }: { asset: Asset }) {
  const category = useCategories().getCategory(asset.categoryCode);
  const { label } = useFeatureStates();
  const site = useSiteLabel();
  const parent = useAsset(asset.parentId ?? undefined);
  const taggable = TAGGABLE_KINDS.includes(category?.kind ?? 'Asset');
  return (
    <div className="space-y-5">
      <DetailCard
        title="Asset"
        items={[
          { label: 'Code', value: <span className="font-mono">{asset.code}</span> },
          { label: 'Category', value: category?.name ?? asset.categoryCode },
          { label: 'Site', value: site(asset.siteId) },
          {
            label: 'Parent',
            value: parent ? (
              <Link to={assetPath(parent.id)} className="rounded font-mono text-link hover:text-link-hover hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary">
                {parent.code}
                {parent.deleted ? ' (deleted)' : ''}
              </Link>
            ) : (
              <NotSet />
            ),
          },
          { label: 'Feature state', value: asset.featureStateCode ? label(asset.featureStateCode) : <NotSet /> },
          {
            label: 'Location',
            value: (
              <span className="font-mono tabular-nums">
                {asset.lat.toFixed(ASSET_CFG.coordinateDecimals)}, {asset.lng.toFixed(ASSET_CFG.coordinateDecimals)}
              </span>
            ),
          },
          { label: 'Note', value: asset.note || <NotSet /> },
          { label: 'Updated', value: formatEventDate(asset.updatedAt) },
        ]}
      />
      {taggable && (
        <div className="grid grid-cols-1 items-stretch gap-5 md:grid-cols-2">
          <AssetTagsCard assetId={asset.id} readOnly={asset.deleted} />
          <AssetRiskCard assetId={asset.id} readOnly={asset.deleted} />
        </div>
      )}
    </div>
  );
}

/** Asset detail (file A1, section 4). */
export default function AssetRecordPage() {
  const { id } = useParams();
  const asset = useAsset(id);
  const navigate = useNavigate();
  return (
    <RecordPage
      key={id}
      record={asset}
      parent={{ label: 'Assets', to: '/assets' }}
      notFound={ASSET_MESSAGES.assetNotFound}
      withTags
      headerExtra={asset && <AssetTagSummary asset={asset.id} max={3} emptyLabel={null} />}
      onEdit={(record) => navigate(`${assetPath(record.id)}/edit`)}
      deleteTarget={assetDeleteTarget}
      restore={(record) => assetsApi.restoreAsset(record.id)}
    >
      {(record) => <AssetDetails asset={record} />}
    </RecordPage>
  );
}
