/** Sample data of the map information layers, shown with a notice when a live source cannot be used. */
import type { Feature, FeatureCollection, LineString } from 'geojson';
import { decodeStreet } from '../../data/overviewNetwork.ts';
import { LOCAL_STREETS, MAIN_STREETS } from '../../data/overviewStreets.ts';
import type { WeatherWarning } from './types.ts';

const HOUR = 3_600_000;

/** Two warnings around `now`, in the shape MET uses. */
export function sampleWarnings(now: Date): WeatherWarning[] {
  const at = (hours: number) => new Date(Math.floor(now.getTime() / HOUR) * HOUR + hours * HOUR).toISOString();
  return [
    {
      id: 'sample-thunder',
      title: 'Thunderstorms Warning',
      kind: 'thunder',
      validFrom: at(-1),
      validTo: at(3),
      text: 'Thunderstorms, heavy rain and strong winds are expected over the states of Selangor (Klang, Kuala Langat, Sepang and Petaling) • Negeri Sembilan (Port Dickson and Seremban).',
      areas: [
        { state: 'Selangor', districts: ['Klang', 'Kuala Langat', 'Sepang', 'Petaling'] },
        { state: 'Negeri Sembilan', districts: ['Port Dickson', 'Seremban'] },
      ],
    },
    {
      id: 'sample-rain',
      title: 'Continuous Rain Warning',
      kind: 'rain',
      validFrom: at(-6),
      validTo: at(42),
      text: 'Continuous rain is expected to occur over the states of Pahang (Rompin, Pekan and Kuantan) • Johor (Mersing and Kota Tinggi).',
      areas: [
        { state: 'Pahang', districts: ['Rompin', 'Pekan', 'Kuantan'] },
        { state: 'Johor', districts: ['Mersing', 'Kota Tinggi'] },
      ],
    },
  ];
}

const MAIN_TONES = ['moderate', 'low', 'heavy', 'low', 'moderate', 'severe', 'low'] as const;
const LOCAL_TONES = ['low', 'low', 'low', 'moderate', 'low', 'low', 'low', 'low', 'heavy', 'low', 'low'] as const;

/** Traffic along the streets of the site. The main road is busier than the local streets. */
export function sampleTraffic(): FeatureCollection<LineString, { tone: string }> {
  const line = (text: string, tone: string): Feature<LineString, { tone: string }> => ({ type: 'Feature', properties: { tone }, geometry: { type: 'LineString', coordinates: decodeStreet(text) } });
  return {
    type: 'FeatureCollection',
    features: [...LOCAL_STREETS.map((street, i) => line(street, LOCAL_TONES[i % LOCAL_TONES.length])), ...MAIN_STREETS.map((street, i) => line(street, MAIN_TONES[i % MAIN_TONES.length]))],
  };
}
