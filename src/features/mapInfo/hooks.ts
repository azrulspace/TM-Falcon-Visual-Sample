import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Feature, FeatureCollection, Geometry } from 'geojson';
import { IS_USING_MAPLIBRE_FALLBACK } from '@/components/map/mapConfig';
import { getServerNow } from '@/lib/dateTime';
import { loadBuildings, loadDistricts, loadFloods, loadForecast, loadSampleTraffic, loadWarnings } from './api';
import type { MapInfoView } from './draw';
import { decodeOutline, districtWarningTone, floodTone, forecastDays, listWarnings } from './rules';
import type { AreaGeometry, BuildingFile, DistrictFeature, ForecastByDistrict, Loaded, MapInfoKey, WeatherWarning } from './types';

interface Resource<T> {
  value: Loaded<T> | null;
  failed: boolean;
}

/** Loads a source while `wanted`. A new `attempt` asks again. */
function useResource<T>(load: () => Promise<Loaded<T>>, wanted: boolean, attempt: number): Resource<T> {
  const [state, setState] = useState<Resource<T>>({ value: null, failed: false });
  useEffect(() => {
    if (!wanted) return;
    let stale = false;
    setState((current) => ({ value: current.value?.sample ? null : current.value, failed: false }));
    load().then(
      (value) => !stale && setState({ value, failed: false }),
      () => !stale && setState({ value: null, failed: true }),
    );
    return () => {
      stale = true;
    };
  }, [load, wanted, attempt]);
  return state;
}

export interface MapInfoData {
  status: 'loading' | 'error' | 'ready';
  /** Sample data is on the map, because the live source could not be used. */
  sample: boolean;
  /** When the live weather was read. */
  fetchedAt: number | null;
  retry: () => void;
  /** Counts the retries, so map tiles are asked for again too. */
  attempt: number;
  view: MapInfoView | null;
  /** The day the weather is read for, in MYT. */
  now: Date;
  days: string[];
  districts: DistrictFeature[];
  forecast: ForecastByDistrict | null;
  warnings: WeatherWarning[];
  floods: Feature<AreaGeometry, { dates: string }>[];
  buildings: BuildingFile | null;
}

type Shapes = FeatureCollection<Geometry, { tone: string }>;
const collection = (features: Shapes['features']): Shapes => ({ type: 'FeatureCollection', features });

/** Everything the map, the panel and the popup show for the active map information layer. */
export function useMapInfo(active: MapInfoKey | null, dayIndex: number): MapInfoData {
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((count) => count + 1), []);
  const weather = active === 'forecast' || active === 'warnings';

  const districts = useResource(loadDistricts, weather, attempt);
  const forecast = useResource(loadForecast, active === 'forecast', attempt);
  const warnings = useResource(loadWarnings, active === 'warnings', attempt);
  const floods = useResource(loadFloods, active === 'floods', attempt);
  const buildings = useResource(loadBuildings, active === 'buildings', attempt);

  // The clock of the weather, read again every minute so a warning ends on time.
  const [now, setNow] = useState(getServerNow);
  useEffect(() => {
    if (!weather) return;
    setNow(getServerNow());
    const timer = setInterval(() => setNow(getServerNow()), 60_000);
    return () => clearInterval(timer);
  }, [weather]);

  const days = useMemo(() => forecastDays(now), [now]);
  const day = days[dayIndex];
  const listed = useMemo(() => listWarnings(warnings.value?.data ?? [], now), [warnings.value, now]);
  // Ends and starts change the colours, the minute itself does not.
  const warningState = listed.map((warning) => `${warning.id}:${new Date(warning.validTo) < now}`).join();

  const traffic = active === 'traffic' && IS_USING_MAPLIBRE_FALLBACK;
  const [trafficShapes, setTrafficShapes] = useState<Shapes | null>(null);
  useEffect(() => {
    if (traffic) void loadSampleTraffic?.().then(setTrafficShapes);
  }, [traffic]);

  const view = useMemo<MapInfoView | null>(() => {
    switch (active) {
      case 'forecast': {
        const byDistrict = forecast.value?.data;
        if (!districts.value || !byDistrict) return null;
        return {
          layer: active,
          data: collection(districts.value.data.features.flatMap((district) => {
            const found = byDistrict[district.properties.code ?? '']?.find((item) => item.date === day);
            return found ? [{ ...district, properties: { tone: found.tone } }] : [];
          })),
        };
      }
      case 'warnings':
        if (!districts.value || !warnings.value) return null;
        return {
          layer: active,
          data: collection(districts.value.data.features.flatMap((district) => {
            const tone = districtWarningTone(listed, district.properties, now);
            return tone ? [{ ...district, properties: { tone } }] : [];
          })),
        };
      case 'floods':
        return floods.value && { layer: active, data: collection(floods.value.data.features.map((place) => ({ ...place, properties: { tone: floodTone(place.properties.dates) } }))) };
      case 'buildings': {
        const file = buildings.value?.data;
        return file
          ? { layer: active, data: collection(file.outlines.map((outline) => ({ type: 'Feature', properties: { tone: 'building' }, geometry: { type: 'Polygon', coordinates: [decodeOutline(outline, file.origin)] } }))) }
          : null;
      }
      case 'trees':
        return { layer: active };
      case 'traffic':
        if (!traffic) return { layer: active };
        return trafficShapes && { layer: active, data: trafficShapes };
      default:
        return null;
    }
    // `listed` and `now` are covered by `warningState`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, day, districts.value, forecast.value, warnings.value, warningState, floods.value, buildings.value, traffic, trafficShapes, attempt]);

  const used = active === 'forecast' ? [districts, forecast] : active === 'warnings' ? [districts, warnings] : active === 'floods' ? [floods] : active === 'buildings' ? [buildings] : [];
  const failed = used.some((resource) => resource.failed) || (traffic && !loadSampleTraffic);
  const live = active === 'forecast' ? forecast.value : active === 'warnings' ? warnings.value : null;

  return {
    status: failed ? 'error' : view ? 'ready' : 'loading',
    sample: Boolean(live?.sample) || traffic,
    fetchedAt: live && !live.sample ? live.fetchedAt : null,
    retry,
    attempt,
    view,
    now,
    days,
    districts: districts.value?.data.features ?? [],
    forecast: forecast.value?.data ?? null,
    warnings: listed,
    floods: floods.value?.data.features ?? [],
    buildings: buildings.value?.data ?? null,
  };
}
