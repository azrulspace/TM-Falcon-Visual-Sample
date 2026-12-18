/** The shapes of Hotspots on the map: street bands, cabinet areas, dots, rings and lines. Pure. */
import type { Feature, FeatureCollection, Geometry } from 'geojson';
import { getOverviewNetwork } from '../../../data/overviewNetwork.ts';
import { feederCableCode, TICKET_CABINETS, TICKET_FEEDERS } from './faultTickets.ts';
import { dayTone, metres, NAMED_STREETS, streetBoxes, type DayTone, type HotspotLevel, type StreetBox, type ZonePoint, type ZoneTable } from './zones.ts';

export interface HotspotShape {
  /** "level:zone id", the same key as the list and the tables. */
  key: string;
  shape: 'fill' | 'line' | 'dot' | 'ring';
  tone: DayTone | 'selected';
  /** Opacity of a fill, when its strength carries a value. */
  strength?: number;
}
export type HotspotShapes = FeatureCollection<Geometry, HotspotShape>;
export type Bounds = [west: number, south: number, east: number, north: number];

export const zoneKey = (level: HotspotLevel, id: string) => `${level}:${id}`;

const BAND = 40;
const REACH = 150;
const ARC_STEPS = 32;
const M_LAT = 110_574;
const M_LNG = 111_175;

/** The ground within 40 m of a street line. */
export function streetBand(line: readonly ZonePoint[]): ZonePoint[] {
  const side = (points: readonly ZonePoint[]) =>
    points.map((point, i): ZonePoint => {
      const [a, b] = [points[Math.max(0, i - 1)], points[Math.min(points.length - 1, i + 1)]];
      const [dx, dy] = [(b[0] - a[0]) * M_LNG, (b[1] - a[1]) * M_LAT];
      const length = Math.hypot(dx, dy) || 1;
      return [point[0] + ((dy / length) * BAND) / M_LNG, point[1] - ((dx / length) * BAND) / M_LAT];
    });
  const ring = [...side(line), ...side([...line].reverse())];
  return [...ring, ring[0]];
}

/** A corner in metres from the point of its cell, with the cabinet on the other side of the edge it starts. */
interface Corner {
  x: number;
  y: number;
  across: string | null;
}

/** The ground nearest to one distribution point, at most 150 m from it. */
function cell(box: StreetBox, others: readonly StreetBox[]): Corner[] {
  let corners: Corner[] = Array.from({ length: ARC_STEPS }, (_, i) => ({ x: REACH * Math.cos((i / ARC_STEPS) * 2 * Math.PI), y: REACH * Math.sin((i / ARC_STEPS) * 2 * Math.PI), across: null }));
  for (const other of others) {
    const [nx, ny] = [(other.lng - box.lng) * M_LNG, (other.lat - box.lat) * M_LAT];
    const limit = (nx * nx + ny * ny) / 2;
    if (limit === 0 || limit >= 2 * REACH * REACH) continue;
    const next: Corner[] = [];
    corners.forEach((from, i) => {
      const to = corners[(i + 1) % corners.length];
      const [a, b] = [from.x * nx + from.y * ny - limit, to.x * nx + to.y * ny - limit];
      if (a <= 0) next.push(from);
      if (a <= 0 !== b <= 0) {
        const t = a / (a - b);
        // Leaving the cell starts the new edge; coming back continues the old one.
        next.push({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t, across: a <= 0 ? other.cabinet : from.across });
      }
    });
    corners = next;
  }
  return corners;
}

const areas = new Map<string, { fill: ZonePoint[][][]; outline: ZonePoint[][] }>();
/** The area of a cabinet: the cells of its points, outlined only where another cabinet or no one is across. */
export function cabinetArea(cabinet: string) {
  const known = areas.get(cabinet);
  if (known) return known;
  const all = streetBoxes();
  const area: { fill: ZonePoint[][][]; outline: ZonePoint[][] } = { fill: [], outline: [] };
  for (const box of all.filter((item) => item.cabinet === cabinet)) {
    const corners = cell(box, all.filter((other) => other !== box && metres([box.lng, box.lat], [other.lng, other.lat]) < 2 * REACH));
    if (corners.length < 3) continue;
    const at = (corner: Corner): ZonePoint => [box.lng + corner.x / M_LNG, box.lat + corner.y / M_LAT];
    area.fill.push([[...corners, corners[0]].map(at)]);
    corners.forEach((corner, i) => {
      if (corner.across !== cabinet) area.outline.push([at(corner), at(corners[(i + 1) % corners.length])]);
    });
  }
  areas.set(cabinet, area);
  return area;
}

/** The shapes of the levels that are on, with the chosen zone last so it draws on top. */
export function hotspotShapes(levels: ReadonlySet<HotspotLevel>, tables: Record<'streets' | 'areas' | 'boxes', ZoneTable>, selected: string | null): HotspotShapes {
  const features: Feature<Geometry, HotspotShape>[] = [];
  const add = (level: HotspotLevel, id: string, days: number, most: number, shapes: Array<[HotspotShape['shape'], Geometry]>) => {
    const key = zoneKey(level, id);
    const tone = key === selected ? 'selected' : dayTone(days, most);
    for (const [shape, geometry] of shapes) features.push({ type: 'Feature', properties: { key, shape, tone }, geometry });
  };
  const { assets, cables } = getOverviewNetwork();
  if (levels.has('streets'))
    for (const row of tables.streets.rows) {
      const ring = streetBand(NAMED_STREETS.find((street) => street.id === row.id)!.line);
      add('streets', row.id, row.days, tables.streets.rows[0].days, [['fill', { type: 'Polygon', coordinates: [ring] }], ['line', { type: 'LineString', coordinates: ring }]]);
    }
  if (levels.has('areas'))
    for (const row of tables.areas.rows) {
      const area = cabinetArea(row.id);
      add('areas', row.id, row.days, tables.areas.rows[0].days, [['fill', { type: 'MultiPolygon', coordinates: area.fill }], ['line', { type: 'MultiLineString', coordinates: area.outline }]]);
    }
  if (levels.has('ticketFeeders'))
    for (const row of TICKET_FEEDERS.rows) {
      const code = feederCableCode(row.id);
      add('ticketFeeders', row.id, row.days, TICKET_FEEDERS.rows[0].days, [['line', { type: 'MultiLineString', coordinates: cables.filter((cable) => cable.code === code).map((cable) => cable.path) }]]);
    }
  if (levels.has('ticketCabinets'))
    for (const row of TICKET_CABINETS.rows) {
      const cabinet = assets.find((asset) => asset.code === row.id);
      if (cabinet) add('ticketCabinets', row.id, row.days, TICKET_CABINETS.rows[0].days, [['ring', { type: 'Point', coordinates: [cabinet.lng, cabinet.lat] }]]);
    }
  if (levels.has('boxes'))
    for (const row of tables.boxes.rows) {
      const box = streetBoxes().find((item) => item.code === row.id)!;
      add('boxes', row.id, row.days, tables.boxes.rows[0].days, [['dot', { type: 'Point', coordinates: [box.lng, box.lat] }]]);
    }
  return { type: 'FeatureCollection', features: features.sort((a, b) => Number(a.properties.tone === 'selected') - Number(b.properties.tone === 'selected')) };
}

/** The box around one zone, or around every shape without a key. Null when nothing is on the map. */
export function boundsOf(shapes: HotspotShapes, key?: string): Bounds | null {
  const box: Bounds = [Infinity, Infinity, -Infinity, -Infinity];
  const visit = (value: unknown): void => {
    if (!Array.isArray(value)) return;
    if (typeof value[0] === 'number') {
      const [lng, lat] = value as ZonePoint;
      [box[0], box[1], box[2], box[3]] = [Math.min(box[0], lng), Math.min(box[1], lat), Math.max(box[2], lng), Math.max(box[3], lat)];
    } else value.forEach(visit);
  };
  for (const feature of shapes.features) if ((!key || feature.properties.key === key) && 'coordinates' in feature.geometry) visit(feature.geometry.coordinates);
  return Number.isFinite(box[0]) ? box : null;
}
