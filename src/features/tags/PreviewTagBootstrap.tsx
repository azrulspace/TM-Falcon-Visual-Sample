import { useEffect } from 'react';
import { useAssets } from '@/contexts/AssetsContext';
import { tagStore } from './store';

export function PreviewTagBootstrap() {
  const { poles } = useAssets();
  useEffect(() => {
    tagStore.seedDetections(
      poles
        .filter((pole) => pole.lifecycle !== 'Deleted')
        .map((pole) => pole.identifier),
    );
  }, [poles]);
  return null;
}
