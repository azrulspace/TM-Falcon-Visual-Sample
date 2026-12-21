import { Link, useNavigate, useParams } from 'react-router-dom';
import { assetDeleteTarget } from '@/features/assets/actions';
import { ASSET_CFG, ASSET_MESSAGES } from '@/features/assets/config';
import { assetsApi, useAsset, useCategories, useFeatureStates, useSiteLabel } from '@/features/assets/hooks';
import { assetPath } from '@/features/assets/paths';
import { DetailCard, NotSet, RecordPage } from '@/features/assets/RecordPage';
import type { Asset } from '@/features/assets/types';
import { formatEventDate } from '@/lib/dateTime';

function AssetDetails({ asset }: { asset: Asset }) {
  const category = useCategories().getCategory(asset.categoryCode);
  const { label } = useFeatureStates();
  const site = useSiteLabel();
  const parent = useAsset(asset.parentId ?? undefined);
  return (
    <DetailCard
        title="Asset"
        items={[
          { label: 'Code', value: <span className="font-mono">{asset.code}</span> },
          { label: 'Category', value: category?.name ?? asset.categoryCode },
          { label: 'Site', value: site(asset.siteId) },
          {
            label: 'Parent',
            value: parent ? (
              <Link to={assetPath(parent.id)} className="rounded font-mono text-link hover:text-link-hover hover:underline focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary">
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
      onEdit={(record) => navigate(`${assetPath(record.id)}/edit`)}
      deleteTarget={assetDeleteTarget}
      restore={(record) => assetsApi.restoreAsset(record.id)}
    >
      {(record) => <AssetDetails asset={record} />}
    </RecordPage>
  );
}
