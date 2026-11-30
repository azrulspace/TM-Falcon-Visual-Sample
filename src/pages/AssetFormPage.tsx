import { useEffect } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { SearchX } from 'lucide-react';
import { AccessDenied } from '@/components/common/AccessDenied';
import { PrototypeNotice } from '@/components/common/PrototypeNotice';
import { TableEmpty, TableError } from '@/components/common/TableParts';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/contexts/ToastContext';
import { AssetForm } from '@/features/assets/AssetForm';
import { ASSET_MESSAGES } from '@/features/assets/config';
import { assetsApi, useAsset, useAssetPermissions, useAssetsLoad } from '@/features/assets/hooks';
import { assetPath } from '@/features/assets/paths';
import { Breadcrumbs } from '@/features/assets/RegisterShell';
import { assetsPreview } from '@/features/assets/store';

/** New asset and Edit asset (file A1, section 3 item 9). */
export default function AssetFormPage() {
  const { id } = useParams();
  const asset = useAsset(id);
  const { canEdit } = useAssetPermissions();
  const load = useAssetsLoad();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const title = id ? `Edit ${asset?.code ?? 'asset'}` : 'New asset';

  useEffect(() => {
    document.title = `${title} | Falcon`;
  }, [title]);

  if (!canEdit) return <AccessDenied pageTitle={title} />;
  if (load.status === 'loading') return <Skeleton aria-label="Loading form" className="mx-auto h-96 w-full max-w-3xl" />;
  if (load.status === 'error') return <TableError message={load.message ?? ASSET_MESSAGES.loadFailure} onRetry={load.retry} />;
  if (id && !asset)
    return (
      <TableEmpty
        icon={<SearchX className="size-5" />}
        title={ASSET_MESSAGES.assetNotFound}
        action={
          <Button variant="outline" size="sm" className="h-8 px-3 text-xs" onClick={() => navigate('/assets')}>
            Back to Assets
          </Button>
        }
      />
    );
  // A deleted asset is restored from its detail page before it can be edited.
  if (asset?.deleted) return <Navigate to={assetPath(asset.id)} replace />;

  return (
    <div className="mx-auto w-full max-w-3xl pb-16">
      <div className="mb-4 space-y-2">
        <Breadcrumbs items={[{ label: 'Assets', to: '/assets' }, ...(asset ? [{ label: asset.code, to: assetPath(asset.id) }, { label: 'Edit' }] : [{ label: 'New asset' }])]} />
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">{title}</h1>
          <PrototypeNotice available={assetsPreview} />
        </div>
      </div>
      <AssetForm
        key={id ?? 'new'}
        asset={asset}
        submitLabel={asset ? 'Save changes' : 'Create asset'}
        savingLabel={asset ? 'Saving' : 'Creating asset'}
        onSubmit={async (input) => {
          const saved = asset ? await assetsApi.updateAsset(asset.id, input) : await assetsApi.createAsset(input);
          addToast('success', asset ? 'Asset saved.' : 'Asset created.');
          navigate(assetPath(saved.id));
        }}
        onCancel={() => navigate(asset ? assetPath(asset.id) : '/assets')}
      />
    </div>
  );
}
