/** The predicted places on the map. Pure. */
import type { Feature, Geometry } from 'geojson';
import { cabinetArea, streetBand, zoneKey, type HotspotShape, type HotspotShapes } from '../threats/hotspots/geometry.ts';
import { NAMED_STREETS } from '../threats/hotspots/zones.ts';
import type { PlaceForecast } from './model.ts';

/**
 * Cabinet areas in the colour of their chance, stronger with more tickets expected. A street shows
 * as the areas it crosses, because a ticket carries a cabinet and not a point, with its own line
 * where the map has one. A chosen place is drawn alone.
 */
export function placeShapes(places: readonly PlaceForecast[], selected: string | null): HotspotShapes {
  const features: Feature<Geometry, HotspotShape>[] = [];
  const drawn = new Set<string>();
  const top = places[0]?.chance ?? 1;
  for (const place of places.filter((item) => !selected || item.id === selected)) {
    const key = zoneKey(place.level, place.id);
    const add = (shape: HotspotShape['shape'], geometry: Geometry, strength?: number) => features.push({ type: 'Feature', properties: { key, shape, tone: place.tone, ...(strength && { strength }) }, geometry });
    for (const code of place.street?.areas ?? [place.id]) {
      // Streets share areas: the likeliest street keeps the colour.
      if (drawn.has(code)) continue;
      drawn.add(code);
      const area = cabinetArea(code);
      if (!area.fill.length) continue;
      add('fill', { type: 'MultiPolygon', coordinates: area.fill }, 0.1 + 0.3 * (place.chance / top));
      add('line', { type: 'MultiLineString', coordinates: area.outline });
    }
    const line = NAMED_STREETS.find((street) => street.name === place.id)?.line;
    if (line) {
      const ring = streetBand(line);
      add('fill', { type: 'Polygon', coordinates: [ring] }, 0.5);
      add('line', { type: 'LineString', coordinates: ring });
    }
  }
  return { type: 'FeatureCollection', features };
}
