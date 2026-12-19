/** Draws the active map information layer under the network of the Overview map. */
import type { FeatureCollection, Geometry } from 'geojson';
import { MAP_INFO_CFG, MAP_INFO_LAYERS } from './config';
import { treeTilesUrl } from './rules';
import type { MapInfoKey } from './types';

/** What the map has to show. `data` holds shapes with a `tone`, a key of the legend. Tiles need none. */
export interface MapInfoView {
  layer: MapInfoKey;
  data?: FeatureCollection<Geometry, { tone: string }>;
}

export const MAP_INFO_SOURCE = 'falcon-map-info';
const FILL = `${MAP_INFO_SOURCE}-fill`;
const LINE = `${MAP_INFO_SOURCE}-line`;
const SELECTED = `${MAP_INFO_SOURCE}-selected`;
const TILES = `${MAP_INFO_SOURCE}-tiles`;

const PICKABLE: readonly MapInfoKey[] = ['forecast', 'warnings', 'floods'];
const FILL_OPACITY: Partial<Record<MapInfoKey, number>> = { forecast: 0.38, warnings: 0.42, floods: 0.4, buildings: 0.55 };

/**
 * Removes the layer that was on and draws `view`. `read` gives the value of a colour token. Areas go
 * under `before.areas`, the streets of Traffic above the cables, which follow the same streets.
 */
export function drawMapInfo(map: any, view: MapInfoView | null, read: (token: string) => string, before: { areas: string; streets: string }) {
  for (const id of [SELECTED, LINE, FILL, TILES]) if (map.getLayer(id)) map.removeLayer(id);
  if (map.getSource(MAP_INFO_SOURCE)) map.removeSource(MAP_INFO_SOURCE);
  if (!view) return;

  const { legend, credit: attribution } = MAP_INFO_LAYERS[view.layer];
  const colour = ['match', ['get', 'tone'], ...legend.flatMap((row) => [row.key, read(row.token)]), read('--category-slate')];
  const edge = read('--primary-foreground');

  if (view.layer === 'trees') {
    const [trees, mangrove] = legend.map((row) => read(row.token));
    map.addSource(MAP_INFO_SOURCE, { type: 'raster', tiles: [treeTilesUrl(trees, mangrove)], tileSize: 256, minzoom: 7, maxzoom: 14, attribution });
    map.addLayer({ id: TILES, type: 'raster', source: MAP_INFO_SOURCE, paint: { 'raster-opacity': 0.5 } }, before.areas);
    return;
  }

  if (view.layer === 'traffic') {
    const live = !view.data;
    map.addSource(MAP_INFO_SOURCE, live ? { type: 'vector', url: 'mapbox://mapbox.mapbox-traffic-v1' } : { type: 'geojson', data: view.data, attribution });
    const tone = live ? colour.with(1, ['get', 'congestion']) : colour;
    map.addLayer(
      {
        id: LINE,
        type: 'line',
        source: MAP_INFO_SOURCE,
        ...(live && { 'source-layer': 'traffic' }),
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': tone, 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 2, 14, 7, 18, 14] },
      },
      before.streets,
    );
    return;
  }

  if (!view.data) return;
  const buildings = view.layer === 'buildings';
  const minzoom = buildings ? { minzoom: MAP_INFO_CFG.buildingsMinZoom } : {};
  map.addSource(MAP_INFO_SOURCE, { type: 'geojson', data: view.data, attribution });
  map.addLayer({ id: FILL, type: 'fill', source: MAP_INFO_SOURCE, ...minzoom, paint: { 'fill-color': colour, 'fill-opacity': FILL_OPACITY[view.layer] } }, before.areas);
  map.addLayer(
    { id: LINE, type: 'line', source: MAP_INFO_SOURCE, ...minzoom, paint: { 'line-color': view.layer === 'forecast' || view.layer === 'warnings' ? edge : colour, 'line-width': 1, 'line-opacity': 0.7 } },
    before.areas,
  );
  if (PICKABLE.includes(view.layer)) {
    map.addLayer({ id: SELECTED, type: 'line', source: MAP_INFO_SOURCE, filter: ['==', ['id'], -1], paint: { 'line-color': edge, 'line-width': 3.5 } }, before.areas);
  }
}

/** Outlines the picked place, or none. */
export function selectMapInfo(map: any, id: number | null) {
  if (map.getLayer(SELECTED)) map.setFilter(SELECTED, ['==', ['id'], id ?? -1]);
}

/** Id of the place under the pointer. */
export function mapInfoAt(map: any, point: { x: number; y: number }): number | null {
  if (!map.getLayer(SELECTED)) return null;
  const feature = map.queryRenderedFeatures(point, { layers: [FILL] })[0];
  return feature ? Number(feature.id) : null;
}
