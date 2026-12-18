import type { AssetLayerKey, CableLayerKey } from '@/contexts/OverviewContext';
import { NETWORK_TOTALS } from '@/data/overviewNetwork';

/**
 * The network layers of the Overview, with one colour and icon each. The map, Map controls, the map
 * legend and the Assets & devices panel all read them from here. `colour` is a category colour key.
 */
export interface AssetLayer {
  key: AssetLayerKey;
  label: string;
  name: string;
  colour: string;
  icon: string;
  count: number;
}

export interface CableLayer {
  key: CableLayerKey;
  label: string;
  name: string;
  colour: string;
  /** Tailwind class of the line swatch. */
  swatch: string;
  /** Null when the site has no cable of this class, so no count is shown. */
  count: number | null;
}

export const ASSET_LAYERS: readonly AssetLayer[] = [
  { key: 'rt', label: 'RT', name: 'Remote Terminal', colour: 'orange', icon: 'server', count: NETWORK_TOTALS.rt },
  { key: 'fdc', label: 'FDC', name: 'Fiber Distribution Cabinet', colour: 'blue', icon: 'archive', count: NETWORK_TOTALS.fdc },
  { key: 'fdp', label: 'FDP', name: 'Fiber Distribution Point', colour: 'teal', icon: 'circleDot', count: NETWORK_TOTALS.fdp },
];

export const CABLE_LAYERS: readonly CableLayer[] = [
  { key: 'fcbl', label: 'FCBL', name: 'Feeder Cable', colour: 'aqua', swatch: 'bg-category-aqua', count: NETWORK_TOTALS.fcbl },
  { key: 'fdcbl', label: 'FDCBL', name: 'Distribution Cable', colour: 'orange', swatch: 'bg-category-orange', count: NETWORK_TOTALS.fdcbl },
  { key: 'jnt', label: 'JNT', name: 'Junction Cable', colour: 'amber', swatch: 'bg-category-amber', count: NETWORK_TOTALS.jnt },
  { key: 'trunk', label: 'TRUNK', name: 'Trunk Cable', colour: 'slate', swatch: 'bg-category-slate', count: null },
];
