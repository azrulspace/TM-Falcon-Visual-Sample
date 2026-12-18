/**
 * The fibre network of Teluk Panglima Garang on the Overview map, with the totals of staging:
 * 2597 assets (8 RT, 50 FDC, 2539 FDP) and 5542 cables (514 FCBL, 5017 FDCBL, 11 JNT).
 * The positions are sample data: points and cables are laid along real street lines, the same way
 * on every load. Built once, on first use. Pure: no React. Reached by tests.
 */
import { LOCAL_STREETS, MAIN_STREETS } from './overviewStreets.ts';

export type NetworkAssetKind = 'rt' | 'fdc' | 'fdp';
export type NetworkCableKind = 'fcbl' | 'fdcbl' | 'jnt';
type Point = [lng: number, lat: number];

export interface NetworkAsset {
  id: string;
  code: string;
  name: string;
  kind: NetworkAssetKind;
  lat: number;
  lng: number;
  featureState: string;
}

export interface NetworkCable {
  /** Unique id. The codes repeat, as they do in staging (F04, F02, F01/F01). */
  id: string;
  code: string;
  name: string;
  kind: NetworkCableKind;
  /** Cable class, for example BAU. */
  cableClass: string;
  featureState: string;
  path: Point[];
}

export interface OverviewNetwork {
  assets: NetworkAsset[];
  cables: NetworkCable[];
}

export const NETWORK_SITE = 'Teluk Panglima Garang';
export const NETWORK_TOTALS = { rt: 8, fdc: 50, fdp: 2539, fcbl: 514, fdcbl: 5017, jnt: 11 } as const;

export const ASSET_KIND_LABELS: Readonly<Record<NetworkAssetKind, { group: string; category: string }>> = {
  rt: { group: 'RT', category: 'RT · Remote Terminal' },
  fdc: { group: 'FDC', category: 'FDC · Fiber Distribution Cabinet' },
  fdp: { group: 'FDP', category: 'FDP · Fiber Distribution Point' },
};

export const CABLE_KIND_LABELS: Readonly<Record<NetworkCableKind, { group: string; category: string }>> = {
  fcbl: { group: 'FCBL', category: 'FCBL · Feeder Cable' },
  fdcbl: { group: 'FDCBL', category: 'FDCBL · Distribution Cable' },
  jnt: { group: 'JNT', category: 'JNT · Junction Cable' },
};

const AS_BUILT = 'As-Built / In Service';
const PLANNED = 'Proposed / Planned';

const RT_CODES = ['TPG_F001', 'TPG_F002', 'TPG_F003', 'TPG_F004', 'TPG_F005', 'TPG_F006', 'TPG_F007', 'TPG_F999-0033'] as const;

const pad = (value: number, size: number) => String(value).padStart(size, '0');
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => `TPG_C${pad(from + i, 3)}`);
/** Cabinet codes in the order staging lists them. */
const FDC_CODES: readonly string[] = [
  ...range(2, 4), 'TPG_C006', 'TPG_C006A', 'TPG_C007', 'TPG_C007A', ...range(8, 20), 'TPG_C020A', 'TPG_C021', 'TPG_C022', 'TPG_C022A', ...range(23, 48),
];

/** Cabinets with a known place in staging: beside Jalan Klang Banting, and the two on Jalan Manggis. */
const PLACED_CABINETS: ReadonlyArray<{ code: string; lat: number; lng: number }> = [
  { code: 'TPG_C002', lat: 2.92672, lng: 101.44871 },
  { code: 'TPG_C016', lat: 2.92388, lng: 101.4666 },
  { code: 'TPG_C030', lat: 2.92388, lng: 101.4574 },
];
/** Distribution points that events join in staging. The nearest point to each place takes the code. */
const PLACED_POINTS: ReadonlyArray<{ code: string; lat: number; lng: number }> = [
  { code: 'TPG_C016_DP0095', lat: 2.923637, lng: 101.468205 },
  { code: 'TPG_C030_DP0005', lat: 2.92378, lng: 101.45546 },
  { code: 'TPG_C030_DP0041', lat: 2.92363, lng: 101.45642 },
];
/** Feeder codes as staging lists them. They repeat along the route. */
const FEEDER_CODES = ['F04', 'F02', 'F01/F01', 'F01/F01', 'F04', 'F10', 'F03', 'F02', 'F15', 'F08', 'F13', 'F16', 'F12', 'F05'] as const;

const METRES_PER_DEGREE = 111_000;
const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]) * METRES_PER_DEGREE;
const round = (value: number) => Math.round(value * 1e6) / 1e6;
const point = (lng: number, lat: number): Point => [round(lng), round(lat)];

/** Decodes an encoded polyline (precision 5) to longitude and latitude pairs. */
export function decodeStreet(text: string): Point[] {
  const values: number[] = [];
  let shift = 0;
  let value = 0;
  for (const char of text) {
    const bits = char.charCodeAt(0) - 63;
    value |= (bits & 31) << shift;
    if (bits >= 32) {
      shift += 5;
      continue;
    }
    values.push(value & 1 ? ~(value >> 1) : value >> 1);
    shift = 0;
    value = 0;
  }
  const points: Point[] = [];
  let lat = 0;
  let lng = 0;
  for (let i = 0; i < values.length; i += 2) {
    lat += values[i];
    lng += values[i + 1];
    points.push([lng / 1e5, lat / 1e5]);
  }
  return points;
}

/** A street with the distance of each vertex from its start. */
interface Street {
  points: Point[];
  at: number[];
  length: number;
}

function streetOf(points: Point[]): Street {
  const at = [0];
  for (let i = 1; i < points.length; i++) at.push(at[i - 1] + distance(points[i - 1], points[i]));
  return { points, at, length: at[at.length - 1] };
}

/** The position at a distance along a street, moved sideways by `side` metres. */
function positionAt(street: Street, metres: number, side = 0): Point {
  let i = 1;
  while (i < street.points.length - 1 && street.at[i] < metres) i++;
  const [a, b] = [street.points[i - 1], street.points[i]];
  const span = street.at[i] - street.at[i - 1] || 1;
  const t = Math.min(1, Math.max(0, (metres - street.at[i - 1]) / span));
  const shift = side / span;
  return point(a[0] + (b[0] - a[0]) * t - (b[1] - a[1]) * shift, a[1] + (b[1] - a[1]) * t + (b[0] - a[0]) * shift);
}

/** The part of a street between two distances, moved sideways by `side` metres. */
function partOf(street: Street, from: number, to: number, side = 0): Point[] {
  const path = [positionAt(street, from, side)];
  street.at.forEach((metres) => {
    if (metres > from + 1 && metres < to - 1) path.push(positionAt(street, metres, side));
  });
  path.push(positionAt(street, to, side));
  return path;
}

function nearestIndex(points: ReadonlyArray<{ lng: number; lat: number }>, target: { lng: number; lat: number }, skip?: Set<number>): number {
  let best = -1;
  let bestDistance = Infinity;
  points.forEach((item, index) => {
    if (skip?.has(index)) return;
    const metres = (item.lng - target.lng) ** 2 + (item.lat - target.lat) ** 2;
    if (metres < bestDistance) [best, bestDistance] = [index, metres];
  });
  return best;
}

interface PlacedPoint {
  lng: number;
  lat: number;
  street: number;
  metres: number;
}

/** Distribution points at an even distance along every street, on alternate sides. */
function placePoints(streets: Street[]): PlacedPoint[] {
  const total = streets.reduce((sum, street) => sum + street.length, 0);
  const step = total / NETWORK_TOTALS.fdp;
  const placed: PlacedPoint[] = [];
  let next = step / 2;
  let start = 0;
  streets.forEach((street, index) => {
    while (next <= start + street.length && placed.length < NETWORK_TOTALS.fdp) {
      const metres = next - start;
      const side = (placed.length % 2 ? -1 : 1) * (9 + ((placed.length * 7) % 12));
      const [lng, lat] = positionAt(street, metres, side);
      placed.push({ lng, lat, street: index, metres });
      next += step;
    }
    start += street.length;
  });
  return placed;
}

/** Cabinet places: the fixed ones, then the centres of the groups of distribution points. */
function placeCabinets(points: PlacedPoint[]): Array<{ lng: number; lat: number }> {
  const fixed = PLACED_CABINETS.length;
  const free = NETWORK_TOTALS.fdc - fixed;
  const centres: Array<{ lng: number; lat: number }> = [
    ...PLACED_CABINETS.map(({ lng, lat }) => ({ lng, lat })),
    ...Array.from({ length: free }, (_, i) => points[Math.floor(((i + 0.5) * points.length) / free)]).map(({ lng, lat }) => ({ lng, lat })),
  ];
  for (let pass = 0; pass < 6; pass++) {
    const sums = centres.map(() => ({ lng: 0, lat: 0, count: 0 }));
    points.forEach((item) => {
      const sum = sums[nearestIndex(centres, item)];
      sum.lng += item.lng;
      sum.lat += item.lat;
      sum.count += 1;
    });
    sums.forEach((sum, index) => {
      if (index >= fixed && sum.count) centres[index] = { lng: sum.lng / sum.count, lat: sum.lat / sum.count };
    });
  }
  // A cabinet stands beside a street, so each free centre moves to its nearest point.
  return centres.map((centre, index) => {
    if (index < fixed) return centre;
    const near = points[nearestIndex(points, centre)];
    return { lng: round(near.lng + 0.00006), lat: round(near.lat + 0.00006) };
  });
}

function buildNetwork(): OverviewNetwork {
  const main = MAIN_STREETS.map((text) => streetOf(decodeStreet(text)));
  const streets = [...main, ...LOCAL_STREETS.map((text) => streetOf(decodeStreet(text)))];
  const longMain = [...main].sort((a, b) => b.length - a.length);

  const placed = placePoints(streets);
  const centres = placeCabinets(placed);
  const freeCodes = FDC_CODES.filter((code) => !PLACED_CABINETS.some((cabinet) => cabinet.code === code));
  // Codes run from west to east, so neighbours have close numbers.
  const order = centres.map((_, index) => index).slice(PLACED_CABINETS.length).sort((a, b) => centres[a].lng - centres[b].lng);
  const codeOfCentre = new Map<number, string>(PLACED_CABINETS.map((cabinet, index) => [index, cabinet.code]));
  order.forEach((centre, index) => codeOfCentre.set(centre, freeCodes[index]));

  const rts: NetworkAsset[] = RT_CODES.map((code, index) => {
    const street = longMain[index % longMain.length];
    const [lng, lat] = positionAt(street, street.length * 0.5, 14);
    return { id: code, code, name: code, kind: 'rt', lat, lng, featureState: AS_BUILT };
  });
  const fdcs: NetworkAsset[] = centres
    .map((centre, index): NetworkAsset => {
      const code = codeOfCentre.get(index)!;
      return { id: code, code, name: code, kind: 'fdc', ...centre, featureState: code === 'TPG_C002' ? PLANNED : AS_BUILT };
    })
    .sort((a, b) => FDC_CODES.indexOf(a.code) - FDC_CODES.indexOf(b.code));

  const taken = new Map<number, string>();
  const used = new Set<number>();
  PLACED_POINTS.forEach((item) => {
    const index = nearestIndex(placed, item, used);
    used.add(index);
    taken.set(index, item.code);
  });
  const reserved = new Set(PLACED_POINTS.map((item) => item.code));
  const counters = new Map<string, number>();
  const fdps: NetworkAsset[] = placed.map((item, index) => {
    let code = taken.get(index);
    while (!code) {
      const cabinet = codeOfCentre.get(nearestIndex(centres, item))!;
      const number = (counters.get(cabinet) ?? 0) + 1;
      counters.set(cabinet, number);
      const candidate = `${cabinet}_DP${pad(number, 4)}`;
      if (!reserved.has(candidate)) code = candidate;
    }
    return { id: code, code, name: code, kind: 'fdp', lat: item.lat, lng: item.lng, featureState: AS_BUILT };
  });

  return { assets: [...rts, ...fdcs, ...fdps], cables: buildCables(streets, main, longMain, placed, fdps) };
}

/** Parallel lanes of the feeder cables on a main street, in metres from its centre line. */
const FEEDER_LANES = [-9, -5.5, 5.5, 9] as const;

function buildCables(streets: Street[], main: Street[], longMain: Street[], placed: PlacedPoint[], fdps: NetworkAsset[]): NetworkCable[] {
  const cable = (kind: NetworkCableKind, number: number, code: string, path: Point[]): NetworkCable => ({
    id: `${CABLE_KIND_LABELS[kind].group}-${pad(number, 4)}`,
    code,
    name: code,
    kind,
    cableClass: 'BAU',
    featureState: AS_BUILT,
    path,
  });

  // Feeder cables: equal pieces along the lanes of every main street.
  const feeders: NetworkCable[] = [];
  const lanes = main.flatMap((street) => FEEDER_LANES.map((side) => ({ street, side })));
  const laneTotal = lanes.reduce((sum, lane) => sum + lane.street.length, 0);
  lanes.forEach(({ street, side }, index) => {
    const left = NETWORK_TOTALS.fcbl - feeders.length - (lanes.length - 1 - index);
    const pieces = index === lanes.length - 1 ? left : Math.min(left, Math.max(1, Math.round((street.length * NETWORK_TOTALS.fcbl) / laneTotal)));
    for (let i = 0; i < pieces; i++) {
      const number = feeders.length + 1;
      feeders.push(cable('fcbl', number, FEEDER_CODES[(number - 1) % FEEDER_CODES.length], partOf(street, (i * street.length) / pieces, ((i + 1) * street.length) / pieces, side)));
    }
  });

  // Distribution cables: one piece along the street to each point, and one from the street to the point.
  const distribution: NetworkCable[] = [];
  const withoutDrop = fdps.length * 2 - NETWORK_TOTALS.fdcbl;
  const gap = Math.floor(fdps.length / withoutDrop);
  placed.forEach((item, index) => {
    const street = streets[item.street];
    const previous = placed[index - 1];
    const from = previous?.street === item.street ? previous.metres : 0;
    const code = fdps[index].code.replace('_DP', '_FD');
    distribution.push(cable('fdcbl', distribution.length + 1, code, partOf(street, from, item.metres, 2.5)));
    const skipsDrop = index % gap === gap - 1 && Math.floor(index / gap) < withoutDrop;
    if (!skipsDrop) distribution.push(cable('fdcbl', distribution.length + 1, code, [positionAt(street, item.metres, 2.5), point(item.lng, item.lat)]));
  });

  // Junction cables run on the longest main streets.
  const junctions = Array.from({ length: NETWORK_TOTALS.jnt }, (_, index) => {
    const street = longMain[index % longMain.length];
    return cable('jnt', index + 1, `TPG-J${pad(index + 1, 2)}`, partOf(street, 0, street.length, 0.5));
  });
  return [...feeders, ...distribution, ...junctions];
}

let cached: OverviewNetwork | null = null;

/** The network, built once. */
export function getOverviewNetwork(): OverviewNetwork {
  cached ??= buildNetwork();
  return cached;
}

let byId: Map<string, NetworkAsset | NetworkCable> | null = null;

/** An asset or cable by its id, ignoring case. */
export function findNetworkRecord(id: string): NetworkAsset | NetworkCable | undefined {
  if (!byId) {
    const { assets, cables } = getOverviewNetwork();
    byId = new Map([...assets, ...cables].map((record) => [record.id.toUpperCase(), record]));
  }
  return byId.get(id.toUpperCase());
}

export const isNetworkCable = (record: NetworkAsset | NetworkCable): record is NetworkCable => 'path' in record;

/** The middle vertex of a cable, where its popup points. */
export function cableCentre(cable: NetworkCable): { lat: number; lng: number } {
  const middle = cable.path.length / 2;
  if (Number.isInteger(middle)) {
    const [a, b] = [cable.path[middle - 1], cable.path[middle]];
    return { lng: (a[0] + b[0]) / 2, lat: (a[1] + b[1]) / 2 };
  }
  const [lng, lat] = cable.path[Math.floor(middle)];
  return { lng, lat };
}
