import { useCallback } from 'react';
import { useToast } from '@/contexts/ToastContext';
import { activeChildren, describeParentBlock, toAssetSaveError } from './rules';
import { assetsApi } from './store';
import type { DeleteTarget } from './DeleteRecordDialog';
import type { Asset, Cable } from './types';

export function assetDeleteTarget(asset: Asset): DeleteTarget {
  const children = activeChildren(assetsApi.getSnapshot().assets, asset.id).length;
  return { code: asset.code, blocked: children ? describeParentBlock(children) : undefined, remove: () => assetsApi.deleteAsset(asset.id) };
}

export const cableDeleteTarget = (cable: Cable): DeleteTarget => ({ code: cable.code, remove: () => assetsApi.deleteCable(cable.id) });

/** Restores a soft deleted record and reports the outcome. */
export function useRestore() {
  const { addToast } = useToast();
  return useCallback(
    async (code: string, restore: () => Promise<unknown>) => {
      try {
        await restore();
        addToast('success', `Restored ${code}.`);
      } catch (error) {
        addToast('error', toAssetSaveError(error).message, undefined, { action: { label: 'Retry', onClick: () => void restore().catch(() => {}) } });
      }
    },
    [addToast],
  );
}
