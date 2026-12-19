import type { MapBounds, MapInfoKey } from './types.ts';

export interface LegendRow {
  /** The `tone` of the shapes this row explains. */
  key: string;
  label: string;
  /** Colour token the map paints with, and the class of the legend dot. Keep the two the same. */
  token: string;
  dot: string;
}

export interface MapInfoLayer {
  key: MapInfoKey;
  label: string;
  legend: readonly LegendRow[];
  /** Where the data comes from, as its licence asks. */
  source: string;
  /** Short credit in the corner of the map. */
  credit: string;
  /** What a click on the map does. */
  hint?: string;
}

/** Rules of the map information layers. */
export const MAP_INFO_CFG = {
  forecastDays: 7,
  /** The public weather service allows few requests, so answers are kept for a while. */
  cacheMs: 10 * 60_000,
  requestTimeoutMs: 12_000,
  /** Building outlines are too small to read when the map is further out. */
  buildingsMinZoom: 13,
  /** A warning that has ended stays in the list this long. */
  endedWarningMs: 12 * 60 * 60_000,
  forecastUrl: 'https://api.data.gov.my/weather/forecast/?contains=Ds@location__location_id&limit=2000',
  warningsUrl: 'https://api.data.gov.my/weather/warning/?limit=100',
  districtsUrl: '/map-data/districts.geojson',
  floodsUrl: '/map-data/floods.geojson',
  buildingsUrl: '/map-data/buildings.json',
  /** ESA WorldCover 2021 as map tiles. The colour map is added by `treeTilesUrl`. */
  treeTiles: 'https://planetarycomputer.microsoft.com/api/data/v1/mosaic/pc1.1797747778.d722933268a544598b264835b6c8b96b/tiles/WebMercatorQuad/{z}/{x}/{y}@2x.png?collection=esa-worldcover&assets=map',
  /** Classes of ESA WorldCover. */
  treeClasses: { trees: 10, mangrove: 95 },
} as const;

/** Views the panel can move the map to. */
export const MALAYSIA_BOUNDS: MapBounds = [99.6, 1.2, 104.6, 6.8];
export const REGION_BOUNDS: MapBounds = [101.15, 2.7, 101.85, 3.25];
export const SITE_BOUNDS: MapBounds = [101.432, 2.904, 101.49, 2.94];

export const MAP_INFO_LAYERS: Readonly<Record<MapInfoKey, MapInfoLayer>> = {
  forecast: {
    key: 'forecast',
    label: 'Weather forecast',
    legend: [
      { key: 'thunder', label: 'Thunderstorms', token: '--category-red', dot: 'bg-category-red' },
      { key: 'thunderPlaces', label: 'Thunderstorms in places', token: '--category-amber', dot: 'bg-category-amber' },
      { key: 'rain', label: 'Rain', token: '--category-blue', dot: 'bg-category-blue' },
      { key: 'dry', label: 'No rain or other', token: '--category-slate', dot: 'bg-category-slate' },
    ],
    hint: 'Click a district for its forecast.',
    credit: 'MET Malaysia',
    source: 'MET Malaysia via data.gov.my. Districts © geoBoundaries (CC BY 3.0).',
  },
  warnings: {
    key: 'warnings',
    label: 'Weather warnings',
    legend: [
      { key: 'thunder', label: 'Thunderstorms', token: '--category-red', dot: 'bg-category-red' },
      { key: 'rain', label: 'Continuous rain', token: '--category-blue', dot: 'bg-category-blue' },
      { key: 'wind', label: 'Strong wind', token: '--category-purple', dot: 'bg-category-purple' },
      { key: 'other', label: 'Other', token: '--category-orange', dot: 'bg-category-orange' },
      { key: 'ended', label: 'No longer in force', token: '--category-slate', dot: 'bg-category-slate' },
    ],
    hint: 'Click a coloured district for its warnings.',
    credit: 'MET Malaysia',
    source: 'MET Malaysia via data.gov.my, warnings for the sea left out. Districts © geoBoundaries (CC BY 3.0), states © geoBoundaries (ODbL).',
  },
  trees: {
    key: 'trees',
    label: 'Tree cover',
    legend: [
      { key: 'trees', label: 'Trees, including plantations', token: '--status-online', dot: 'bg-status-online' },
      { key: 'mangrove', label: 'Mangrove', token: '--category-teal', dot: 'bg-category-teal' },
    ],
    credit: '© ESA WorldCover 2021',
    source: '© ESA WorldCover project 2021, contains modified Copernicus Sentinel data (CC BY 4.0), via Microsoft Planetary Computer. Oil palm and other plantations count as trees.',
  },
  floods: {
    key: 'floods',
    label: 'Flood history',
    legend: [
      { key: 'once', label: 'Reported flooded once', token: '--category-aqua', dot: 'bg-category-aqua' },
      { key: 'few', label: '2 or 3 times', token: '--primary', dot: 'bg-primary' },
      { key: 'many', label: '4 times or more', token: '--category-purple', dot: 'bg-category-purple' },
    ],
    hint: 'Click a place for its flood dates.',
    credit: 'Google Groundsource',
    source: 'Google Groundsource (CC BY 4.0): flood reports from news, drawn as the place each report named. Not every place or date is right.',
  },
  buildings: {
    key: 'buildings',
    label: 'Buildings',
    legend: [{ key: 'building', label: 'Building, any type', token: '--category-amber', dot: 'bg-category-amber' }],
    credit: 'Google Open Buildings',
    source: 'Google Open Buildings v3 (CC BY 4.0): outlines found on satellite images up to May 2023, kept where Google is at least 70% sure. There is no building type.',
  },
  traffic: {
    key: 'traffic',
    label: 'Traffic',
    legend: [
      { key: 'low', label: 'Moving freely', token: '--status-online', dot: 'bg-status-online' },
      { key: 'moderate', label: 'Slower', token: '--category-amber', dot: 'bg-category-amber' },
      { key: 'heavy', label: 'Heavy', token: '--category-orange', dot: 'bg-category-orange' },
      { key: 'severe', label: 'Standstill', token: '--category-red', dot: 'bg-category-red' },
    ],
    credit: '© OpenStreetMap contributors',
    source: 'Live traffic © Mapbox, © OpenStreetMap contributors.',
  },
};

/** Order of the buttons in the toolbar. */
export const MAP_INFO_ORDER: readonly MapInfoKey[] = ['forecast', 'warnings', 'trees', 'floods', 'buildings', 'traffic'];
