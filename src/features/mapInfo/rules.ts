/** Pure rules of the map information layers: reading the sources, matching places and counting. */
import { mytDay } from '../../lib/calendar.ts';
import { MAP_INFO_CFG } from './config.ts';
import type {
  AreaGeometry,
  BuildingFile,
  DayForecast,
  DistrictFeature,
  DistrictProperties,
  ForecastByDistrict,
  ForecastTone,
  MapBounds,
  WarningArea,
  WarningTone,
  WeatherWarning,
} from './types.ts';

/** One row of the MET Malaysia forecast. The texts are in Malay only. */
export interface ForecastRow {
  location: { location_id: string };
  date: string;
  morning_forecast: string;
  afternoon_forecast: string;
  night_forecast: string;
  summary_forecast: string;
  min_temp: number;
  max_temp: number;
}

export interface WarningRow {
  warning_issue: { title_en: string };
  valid_from: string | null;
  valid_to: string | null;
  text_en: string;
}

const SPREAD: ReadonlyArray<[malay: string, english: string]> = [
  ['di satu dua tempat', ' in one or two places'],
  ['di beberapa tempat', ' in places'],
  ['di kebanyakan tempat', ' in most places'],
  ['menyeluruh', ' everywhere'],
];

/** MET forecast text in English. A text that is not known is shown as it is. */
export function translateForecast(text: string): string {
  const lower = text.trim().toLowerCase();
  const spread = SPREAD.find(([malay]) => lower.includes(malay))?.[1] ?? '';
  if (lower.startsWith('ribut petir')) return `Thunderstorms${spread}`;
  if (lower.startsWith('tiada hujan')) return 'No rain';
  if (lower.startsWith('hujan')) return `Rain${spread}`;
  if (lower.startsWith('berangin')) return 'Windy';
  if (lower.startsWith('berjerebu')) return 'Hazy';
  return text.trim() || 'No forecast';
}

export function forecastTone(summary: string): ForecastTone {
  if (summary.startsWith('Thunderstorms')) return summary.endsWith(' in places') || summary.endsWith('two places') ? 'thunderPlaces' : 'thunder';
  return summary.startsWith('Rain') ? 'rain' : 'dry';
}

export function parseForecast(rows: readonly ForecastRow[]): ForecastByDistrict {
  const result: ForecastByDistrict = {};
  for (const row of rows) {
    const summary = translateForecast(row.summary_forecast);
    (result[row.location.location_id] ??= []).push({
      date: row.date,
      tone: forecastTone(summary),
      summary,
      morning: translateForecast(row.morning_forecast),
      afternoon: translateForecast(row.afternoon_forecast),
      night: translateForecast(row.night_forecast),
      minTemp: row.min_temp,
      maxTemp: row.max_temp,
    });
  }
  for (const days of Object.values(result)) days.sort((a, b) => a.date.localeCompare(b.date));
  return result;
}

const SAMPLE_TEXT: Record<string, string> = { n: 'No rain', w: 'Windy', r: 'Rain in places', R: 'Rain in most places', t: 'Thunderstorms in places', T: 'Thunderstorms in most places' };

/** The days from `now` on, as calendar days in MYT. */
export function forecastDays(now: Date, count: number = MAP_INFO_CFG.forecastDays): string[] {
  return Array.from({ length: count }, (_, i) => mytDay(new Date(now.getTime() + i * 86_400_000)));
}

/** Sample forecast (see scripts/build_map_data.py), moved to the days from `now` on. */
export function parseSampleForecast(sample: Readonly<Record<string, string>>, now: Date): ForecastByDistrict {
  const days = forecastDays(now);
  return Object.fromEntries(
    Object.entries(sample).map(([code, text]) => [
      code,
      text.split(' ').map((day, i): DayForecast => {
        const [summary, morning, afternoon, night] = [...day.slice(0, 4)].map((letter) => SAMPLE_TEXT[letter]);
        return { date: days[i], tone: forecastTone(summary), summary, morning, afternoon, night, minTemp: Number(day.slice(4, 6)), maxTemp: Number(day.slice(6, 8)) };
      }),
    ]),
  );
}

/** "Today", "Tomorrow", then "Mon 21". */
export function dayLabel(day: string, index: number): string {
  if (index === 0) return 'Today';
  if (index === 1) return 'Tomorrow';
  const date = new Date(`${day}T00:00:00Z`);
  return `${date.toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' })} ${date.getUTCDate()}`;
}

/** The states and districts in "over the states of Perak (Kinta, Kampar and Muallim) • Pahang (Jerantut) until". */
export function parseWarningAreas(text: string): WarningArea[] {
  const list = text.match(/over the states? of (.+?)(?= until\b| within\b| from\b|(?<!\b[A-Z])\.(?:\s|$)|$)/)?.[1];
  if (!list) return [];
  return list
    .split('•')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const match = part.match(/^([^(]+?)\s*(?:\((.+)\))?$/);
      const districts = match?.[2]?.split(/,|\band\b/).map((name) => name.trim()).filter(Boolean);
      return { state: match?.[1].trim() ?? part, districts: districts?.length ? districts : null };
    });
}

function warningKind(title: string): WeatherWarning['kind'] {
  const lower = title.toLowerCase();
  if (lower.includes('thunderstorm')) return 'thunder';
  if (lower.includes('rain')) return 'rain';
  return lower.includes('wind') ? 'wind' : 'other';
}

/** MET times have no zone. They are Malaysian time. */
const withZone = (time: string) => (/[Z+]/.test(time) ? time : `${time}+08:00`);

/** Warnings for land with a period and a place. Warnings for the sea and "No advisory" are left out. */
export function parseWarnings(rows: readonly WarningRow[]): WeatherWarning[] {
  return rows.flatMap((row) => {
    const areas = parseWarningAreas(row.text_en);
    if (!row.valid_from || !row.valid_to || areas.length === 0) return [];
    const title = row.warning_issue.title_en;
    return [{ id: `${title}|${row.valid_from}|${row.valid_to}|${areas.map((area) => area.state).join()}`, title, kind: warningKind(title), validFrom: withZone(row.valid_from), validTo: withZone(row.valid_to), text: row.text_en, areas }];
  });
}

export const hasEnded = (warning: WeatherWarning, now: Date) => new Date(warning.validTo) < now;

/** In force or coming first, then the ones that ended a short while ago. */
export function listWarnings(warnings: readonly WeatherWarning[], now: Date): WeatherWarning[] {
  return warnings
    .filter((warning) => now.getTime() - new Date(warning.validTo).getTime() < MAP_INFO_CFG.endedWarningMs)
    .sort((a, b) => Number(hasEnded(a, now)) - Number(hasEnded(b, now)) || a.validTo.localeCompare(b.validTo));
}

const STATE_ALIASES: Record<string, string> = { 'n sembilan': 'negeri sembilan', melaka: 'malacca', 'pulau pinang': 'penang', 'ft kuala lumpur': 'kuala lumpur', 'ft putrajaya': 'putrajaya', 'ft labuan': 'labuan' };
const DISTRICT_ALIASES: Record<string, string> = { 'ulu selangor': 'hulu selangor', 'ulu langat': 'hulu langat', kulaijaya: 'kulai', ledang: 'tangkak', 'tanah tinggi cameron': 'cameron highlands', 'larut matang dan selama': 'larut dan matang' };

const plain = (name: string) => name.toLowerCase().replace(/[^a-z]+/g, ' ').trim();
const sameState = (a: string, b: string) => (STATE_ALIASES[plain(a)] ?? plain(a)) === (STATE_ALIASES[plain(b)] ?? plain(b));
const sameDistrict = (a: string, b: string) => (DISTRICT_ALIASES[plain(a)] ?? plain(a)) === (DISTRICT_ALIASES[plain(b)] ?? plain(b));

export const coversDistrict = (warning: WeatherWarning, district: DistrictProperties) =>
  warning.areas.some((area) => sameState(area.state, district.state) && (!area.districts || area.districts.some((name) => sameDistrict(name, district.name))));

export const warningTone = (warning: WeatherWarning, now: Date): WarningTone => (hasEnded(warning, now) ? 'ended' : warning.kind);

/** Tone of a district on the warnings map: its first warning in list order, or none. */
export function districtWarningTone(listed: readonly WeatherWarning[], district: DistrictProperties, now: Date): WarningTone | null {
  const first = listed.find((warning) => coversDistrict(warning, district));
  return first ? warningTone(first, now) : null;
}

function inRing(ring: readonly (readonly number[])[], lng: number, lat: number): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[j];
    if (y1 > lat !== y2 > lat && lng < ((x2 - x1) * (lat - y1)) / (y2 - y1) + x1) inside = !inside;
  }
  return inside;
}

export function containsPoint(geometry: AreaGeometry, lng: number, lat: number): boolean {
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  return polygons.some(([outer, ...holes]) => inRing(outer, lng, lat) && !holes.some((hole) => inRing(hole, lng, lat)));
}

export const findDistrict = (districts: readonly DistrictFeature[], lng: number, lat: number) => districts.find((district) => containsPoint(district.geometry, lng, lat));

/** Flood dates of a place, newest first. */
export const floodDates = (dates: string) => dates.split(',').filter(Boolean).sort().reverse();

export function floodTone(dates: string): 'once' | 'few' | 'many' {
  const count = floodDates(dates).length;
  if (count >= 4) return 'many';
  return count >= 2 ? 'few' : 'once';
}

/** The closed ring of one building. The file holds steps of a millionth of a degree from the point before. */
export function decodeOutline(numbers: readonly number[], [west, south]: readonly [number, number]): [number, number][] {
  const ring: [number, number][] = [];
  let x = 0;
  let y = 0;
  for (let i = 0; i < numbers.length; i += 2) {
    x += numbers[i];
    y += numbers[i + 1];
    ring.push([west + x / 1e6, south + y / 1e6]);
  }
  ring.push(ring[0]);
  return ring;
}

/** Buildings whose first corner is inside the box. */
export function countBuildings(file: BuildingFile, [west, south, east, north]: MapBounds): number {
  const [x1, y1, x2, y2] = [west - file.origin[0], south - file.origin[1], east - file.origin[0], north - file.origin[1]].map((value) => value * 1e6);
  return file.outlines.reduce((count, [x, y]) => count + Number(x >= x1 && x <= x2 && y >= y1 && y <= y2), 0);
}

export const boxesOverlap = (a: MapBounds, b: MapBounds) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

/** Tile address of the tree cover with the two classes in the given colours ("#RRGGBB"). Other classes stay empty. */
export function treeTilesUrl(trees: string, mangrove: string): string {
  const rgba = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)).concat(255);
  const colours = { [MAP_INFO_CFG.treeClasses.trees]: rgba(trees), [MAP_INFO_CFG.treeClasses.mangrove]: rgba(mangrove) };
  return `${MAP_INFO_CFG.treeTiles}&colormap=${encodeURIComponent(JSON.stringify(colours))}`;
}

/** "Fri 18 Dec, 9:00 am" in MYT. */
export const formatWarningTime = (time: string | number) =>
  new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kuala_Lumpur' }).format(new Date(time));

/** "Fri 18 Dec, 9:00 am to 1:00 pm", with the second day only when it is another day. */
export function formatPeriod(from: string, to: string): string {
  const end = new Date(to);
  return `${formatWarningTime(from)} to ${mytDay(new Date(from)) === mytDay(end) ? formatClock(end.getTime()) : formatWarningTime(to)}`;
}

/** "11:33 am" in MYT. */
export const formatClock = (time: number) => new Intl.DateTimeFormat('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kuala_Lumpur' }).format(new Date(time));

/** "24 Oct 2022" for a calendar day. */
export const formatDay = (day: string) => new Date(`${day.slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
