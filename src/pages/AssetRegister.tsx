import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Boxes, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { assetDeleteTarget } from '@/features/assets/actions';
import { ASSET_CATEGORY_CODES } from '@/features/assets/config';
import { assetsApi, useAssetPermissions, useAssets } from '@/features/assets/hooks';
import { assetPath } from '@/features/assets/paths';
import { RegisterList } from '@/features/assets/RegisterList';
import type { Asset } from '@/features/assets/types';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';

const restore = (asset: Asset) => assetsApi.restoreAsset(asset.id);

/** The Asset tab: RT, FDC and FDP records with their site and feature state. */
export default function AssetRegister() {
  const { canEdit } = useAssetPermissions();
  const { isTablet } = useUiMode();
  const navigate = useNavigate();
  const edit = useCallback((asset: Asset) => navigate(`${assetPath(asset.id)}/edit`), [navigate]);

  return (
    <RegisterList
      tab="asset"
      intro="The cabinets and distribution points of the fibre network (RT, FDC and FDP), with their location."
      noun={['asset', 'assets']}
      icon={Boxes}
      categoryCodes={ASSET_CATEGORY_CODES}
      useRows={useAssets}
      pathOf={assetPath}
      onEdit={edit}
      deleteTarget={assetDeleteTarget}
      restore={restore}
      stateFilter
      action={
        canEdit && (
          <Button size="sm" className={cn('gap-1.5 font-semibold', isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs')} onClick={() => navigate('/assets/new')}>
            <Plus className="size-3.5" />
            Add asset
          </Button>
        )
      }
    />
  );
}
