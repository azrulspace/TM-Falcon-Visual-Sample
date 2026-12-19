import type { Feature, FeatureCollection, MultiPolygon, Polygon } from 'geojson';

/** The map information layers of the Overview. One can be on at a time. */
export type MapInfoKey = 'forecast' | 'warnings' | 'trees' | 'floods' | 'buildings' | 'traffic';

export type AreaGeometry = Polygon | MultiPolygon;

/** One district of public/map-data/districts.geojson. `code` is the MET Malaysia location id. */
export interface DistrictProperties {
  name: string;
  state: string;
  code: string | null;
}
export type DistrictFeature = Feature<AreaGeometry, DistrictProperties>;
export type DistrictCollection = FeatureCollection<AreaGeometry, DistrictProperties>;

/** Colour group of a forecast, the same as its legend row. */
export type ForecastTone = 'thunder' | 'thunderPlaces' | 'rain' | 'dry';

export interface DayForecast {
  /** Calendar day in MYT, for example "2026-12-19". */
  date: string;
  tone: ForecastTone;
  summary: string;
  morning: string;
  afternoon: string;
  night: string;
  minTemp: number;
  maxTemp: number;
}

/** Forecast days per MET location id, oldest first. */
export type ForecastByDistrict = Record<string, DayForecast[]>;

export type WarningTone = 'thunder' | 'rain' | 'wind' | 'other' | 'ended';

/** A state named in a warning. `districts` is null when the whole state is meant. */
export interface WarningArea {
  state: string;
  districts: string[] | null;
}

export interface WeatherWarning {
  id: string;
  title: string;
  kind: Exclude<WarningTone, 'ended'>;
  validFrom: string;
  validTo: string;
  text: string;
  areas: WarningArea[];
}

/** Loaded data with the time it was read. `sample` is true when the live source did not answer. */
export interface Loaded<T> {
  data: T;
  fetchedAt: number;
  sample: boolean;
}

/** public/map-data/buildings.json. Outlines are whole numbers, see `decodeOutline`. */
export interface BuildingFile {
  origin: [lng: number, lat: number];
  bounds: [west: number, south: number, east: number, north: number];
  outlines: number[][];
}

export type MapBounds = [west: number, south: number, east: number, north: number];

/** A place the user clicked on one of the layers. */
export interface MapInfoPick {
  layer: MapInfoKey;
  /** Id of the feature in the data of the layer. */
  id: number;
  lng: number;
  lat: number;
}
