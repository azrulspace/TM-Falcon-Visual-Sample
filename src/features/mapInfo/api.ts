/**
 * Reads the sources of the map information layers. Weather comes live from MET Malaysia (data.gov.my),
 * the rest from public/map-data. Answers are kept in memory for a short while. When the live weather
 * does not answer, development and demo builds return sample data with `sample: true`.
 */
import type { FeatureCollection } from 'geojson';
import { getServerNow } from '@/lib/dateTime';
import { MAP_INFO_CFG } from './config';
import { parseForecast, parseSampleForecast, parseWarnings, type ForecastRow, type WarningRow } from './rules';
import type { AreaGeometry, BuildingFile, DistrictCollection, ForecastByDistrict, Loaded, WeatherWarning } from './types';

/** The same gate as the other prototype data, see AGENTS.md section 12. */
const SAMPLE_ALLOWED = import.meta.env.DEV || import.meta.env.VITE_DEMO_DATA === 'true';

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { signal: AbortSignal.timeout(MAP_INFO_CFG.requestTimeoutMs) });
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return response.json() as Promise<T>;
}

/** Keeps one answer. Sample data and errors are not kept, so Retry always asks again. */
function cached<T>(read: () => Promise<{ data: T; sample?: boolean }>, keepMs: number): () => Promise<Loaded<T>> {
  let kept: Promise<Loaded<T>> | null = null;
  let keptAt = 0;
  return () => {
    if (kept && Date.now() - keptAt < keepMs) return kept;
    keptAt = Date.now();
    const request = read().then(({ data, sample = false }) => {
      if (sample && kept === request) kept = null;
      return { data, sample, fetchedAt: getServerNow().getTime() };
    });
    kept = request;
    request.catch(() => {
      if (kept === request) kept = null;
    });
    return request;
  };
}

/** A file that only changes with a new build. */
const file = <T,>(url: string) => cached(async () => ({ data: await getJson<T>(url) }), Infinity);

/** `sample` is null in production, so the build leaves the sample data out. */
async function liveOr<T>(live: () => Promise<T>, sample: (() => Promise<T>) | null): Promise<{ data: T; sample?: boolean }> {
  try {
    return { data: await live() };
  } catch (error) {
    if (!sample) throw error;
    return { data: await sample(), sample: true };
  }
}

export const loadDistricts = file<DistrictCollection>(MAP_INFO_CFG.districtsUrl);
export const loadFloods = file<FeatureCollection<AreaGeometry, { dates: string }>>(MAP_INFO_CFG.floodsUrl);
export const loadBuildings = file<BuildingFile>(MAP_INFO_CFG.buildingsUrl);

/** Sample traffic for a map without a Mapbox token. Null in production. */
export const loadSampleTraffic = SAMPLE_ALLOWED ? async () => (await import('./sample')).sampleTraffic() : null;

export const loadForecast = cached<ForecastByDistrict>(
  () =>
    liveOr(
      async () => parseForecast(await getJson<ForecastRow[]>(MAP_INFO_CFG.forecastUrl)),
      SAMPLE_ALLOWED ? async () => parseSampleForecast((await import('./sampleForecast.json')).default, getServerNow()) : null,
    ),
  MAP_INFO_CFG.cacheMs,
);

export const loadWarnings = cached<WeatherWarning[]>(
  () =>
    liveOr(
      async () => parseWarnings(await getJson<WarningRow[]>(MAP_INFO_CFG.warningsUrl)),
      SAMPLE_ALLOWED ? async () => (await import('./sample')).sampleWarnings(getServerNow()) : null,
    ),
  MAP_INFO_CFG.cacheMs,
);
