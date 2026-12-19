import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { MAP_INFO_LAYERS, MAP_INFO_ORDER, SITE_BOUNDS } from '../features/mapInfo/config.ts';
import * as rules from '../features/mapInfo/rules.ts';
import { sampleTraffic, sampleWarnings } from '../features/mapInfo/sample.ts';
import type { BuildingFile, DistrictCollection } from '../features/mapInfo/types.ts';

const NOW = new Date('2026-12-19T14:00:00+08:00');
const read = <T>(path: string) => JSON.parse(readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8')) as T;
const districts = read<DistrictCollection>('public/map-data/districts.geojson').features;
const district = (name: string) => districts.find((item) => item.properties.name === name)!.properties;

const warning = (title: string, text: string, from: string | null = '2026-12-19T13:00:00', to: string | null = '2026-12-19T16:00:00') => ({ warning_issue: { title_en: title }, valid_from: from, valid_to: to, text_en: text });
const THUNDER = 'Thunderstorms, heavy rain and strong winds are expected over the states of Perak (Kuala Kangsar, Kinta and Hilir Perak) • N. Sembilan • Selangor (Hulu Selangor) until 4:00 PM; Saturday, 19 December 2026.';

test('Map information: six layers, each with a legend, a source and a credit', () => {
  assert.deepEqual([...MAP_INFO_ORDER].sort(), Object.keys(MAP_INFO_LAYERS).sort());
  for (const layer of Object.values(MAP_INFO_LAYERS)) {
    assert.ok(layer.legend.length > 0 && layer.source && layer.credit, layer.key);
    for (const row of layer.legend) assert.equal(row.dot, `bg-${row.token.slice(2)}`, 'the dot and the map use one token');
  }
});

test('Forecast: Malay texts in English, with the colour of their legend row', () => {
  const cases: Array<[string, string, string]> = [
    ['Ribut petir di beberapa tempat', 'Thunderstorms in places', 'thunderPlaces'],
    ['Ribut petir di kebanyakan tempat', 'Thunderstorms in most places', 'thunder'],
    ['Hujan di beberapa tempat', 'Rain in places', 'rain'],
    ['Hujan menyeluruh', 'Rain everywhere', 'rain'],
    ['Tiada Hujan', 'No rain', 'dry'],
    ['Berangin', 'Windy', 'dry'],
    ['Teks baharu', 'Teks baharu', 'dry'],
  ];
  for (const [malay, english, tone] of cases) {
    assert.equal(rules.translateForecast(malay), english);
    assert.equal(rules.forecastTone(english), tone, english);
  }
});

test('Forecast: rows become days per district, oldest first', () => {
  const row = (date: string) => ({ location: { location_id: 'Ds060' }, date, morning_forecast: 'Tiada Hujan', afternoon_forecast: 'Ribut petir di beberapa tempat', night_forecast: 'Tiada Hujan', summary_forecast: 'Ribut petir di beberapa tempat', min_temp: 24, max_temp: 32 });
  const days = rules.parseForecast([row('2026-12-20'), row('2026-12-19')]).Ds060;
  assert.deepEqual(days.map((day) => day.date), ['2026-12-19', '2026-12-20']);
  assert.equal(days[0].afternoon, 'Thunderstorms in places');
});

test('Forecast: the days are Malaysian days, also just after midnight', () => {
  const days = rules.forecastDays(new Date('2026-12-18T16:30:00Z'));
  assert.equal(days.length, 7);
  assert.equal(days[0], '2026-12-19');
  assert.deepEqual(days.slice(0, 3).map(rules.dayLabel), ['Today', 'Tomorrow', 'Mon 21']);
});

test('Sample forecast: seven days from today for every district on the map', () => {
  const sample = rules.parseSampleForecast(read('src/features/mapInfo/sampleForecast.json'), NOW);
  for (const { properties } of districts) {
    const days = sample[properties.code ?? ''];
    assert.equal(days?.length, 7, properties.name);
    assert.equal(days[0].date, '2026-12-19');
    assert.ok(days.every((day) => day.minTemp < day.maxTemp && day.summary && day.night), properties.name);
  }
});

test('Warnings: places are read from the text, the sea and "No advisory" are left out', () => {
  const parsed = rules.parseWarnings([
    warning('Thunderstorms Warning', THUNDER),
    warning('Strong Winds and Rough Seas Warning', 'SECTION A: Thunderstorms are expected over the waters of Selangor until 5:00 PM.'),
    warning('No Advisory', 'No Tropical Cyclone system is observed', null, null),
    warning('Continuous Rain Warning', 'Continuous rain is expected to occur over the states of Johor (Mersing and Kulai) within the period of Saturday.'),
  ]);
  assert.deepEqual(parsed.map((item) => item.kind), ['thunder', 'rain']);
  assert.deepEqual(parsed[0].areas, [
    { state: 'Perak', districts: ['Kuala Kangsar', 'Kinta', 'Hilir Perak'] },
    { state: 'N. Sembilan', districts: null },
    { state: 'Selangor', districts: ['Hulu Selangor'] },
  ]);
  assert.equal(new Date(parsed[0].validTo).toISOString(), '2026-12-19T08:00:00.000Z');
});

test('Warnings: cover the named districts, or a whole state when none is named', () => {
  const [item] = rules.parseWarnings([warning('Thunderstorms Warning', THUNDER)]);
  for (const name of ['Kinta', 'Hulu Selangor', 'Seremban', 'Port Dickson']) assert.ok(rules.coversDistrict(item, district(name)), name);
  for (const name of ['Kuala Langat', 'Manjung']) assert.ok(!rules.coversDistrict(item, district(name)), name);
});

test('Warnings: one in force comes before an ended one, and old ones leave the list', () => {
  const listed = rules.listWarnings(
    rules.parseWarnings([
      warning('Thunderstorms Warning', THUNDER, '2026-12-19T08:00:00', '2026-12-19T12:00:00'),
      warning('Continuous Rain Warning', THUNDER),
      warning('Thunderstorms Warning', THUNDER, '2026-12-17T08:00:00', '2026-12-17T12:00:00'),
    ]),
    NOW,
  );
  assert.deepEqual(listed.map((item) => rules.warningTone(item, NOW)), ['rain', 'ended']);
  assert.equal(rules.districtWarningTone(listed, district('Kinta'), NOW), 'rain');
  assert.equal(rules.districtWarningTone(listed, district('Kuala Langat'), NOW), null);
});

test('Warnings: the period names the second day only when it differs', () => {
  assert.equal(rules.formatPeriod('2026-12-18T09:00:00+08:00', '2026-12-18T13:00:00+08:00'), 'Fri 18 Dec, 9:00 am to 1:00 pm');
  assert.equal(rules.formatPeriod('2026-12-19T00:00:00+08:00', '2026-12-21T23:59:59+08:00'), 'Sat 19 Dec, 12:00 am to Mon 21 Dec, 11:59 pm');
});

test('Sample warnings: in force now, and every district they name is on the map', () => {
  const names = new Set(districts.map((item) => `${item.properties.state}/${item.properties.name}`));
  for (const item of sampleWarnings(NOW)) {
    assert.ok(!rules.hasEnded(item, NOW));
    for (const area of item.areas) for (const name of area.districts ?? []) assert.ok(names.has(`${area.state}/${name}`), name);
  }
});

test('Districts: unique ids, a forecast place each, and the site is in Kuala Langat', () => {
  assert.equal(new Set(districts.map((item) => item.id)).size, districts.length);
  assert.ok(districts.every((item) => item.properties.code));
  assert.equal(rules.findDistrict(districts, 101.4571, 2.9224)?.properties.name, 'Kuala Langat');
});

test('Floods: dates newest first, coloured by how often', () => {
  assert.deepEqual(rules.floodDates('2020-01-02,2022-03-04'), ['2022-03-04', '2020-01-02']);
  assert.deepEqual(['2020-01-01', '2020-01-01,2021-01-01', '2018-01-01,2019-01-01,2020-01-01,2021-01-01'].map(rules.floodTone), ['once', 'few', 'many']);
});

test('Buildings: outlines are closed rings, and only the ones in view are counted', () => {
  const file: BuildingFile = { origin: [101, 2], bounds: [101, 2, 102, 3], outlines: [[1000, 1000, 100, 0, 0, 100], [900_000, 900_000, 100, 0, 0, 100]] };
  const ring = rules.decodeOutline(file.outlines[0], file.origin);
  assert.deepEqual(ring, [[101.001, 2.001], [101.0011, 2.001], [101.0011, 2.0011], [101.001, 2.001]]);
  assert.equal(rules.countBuildings(file, [101, 2, 101.5, 2.5]), 1);
  assert.equal(rules.countBuildings(file, [101, 2, 102, 3]), 2);
});

test('Map data files: buildings lie inside the site and floods hold dates', () => {
  for (const name of ['buildings.json', 'floods.geojson']) assert.ok(existsSync(new URL(`../../public/map-data/${name}`, import.meta.url)), name);
  const file = read<BuildingFile>('public/map-data/buildings.json');
  assert.ok(file.outlines.length > 5000);
  assert.ok(rules.countBuildings(file, file.bounds) > file.outlines.length * 0.99);
  assert.ok(rules.boxesOverlap(SITE_BOUNDS, file.bounds));
  const floods = read<{ features: { id: number; properties: { dates: string } }[] }>('public/map-data/floods.geojson').features;
  assert.ok(floods.length > 0 && floods.every((place) => /^\d{4}-\d{2}-\d{2}(,\d{4}-\d{2}-\d{2})*$/.test(place.properties.dates)));
});

test('Tree cover: only trees and mangrove get a colour', () => {
  const url = new URL(rules.treeTilesUrl('#22C55E', '#2DD4BF').replace(/[{}]/g, ''));
  assert.deepEqual(JSON.parse(url.searchParams.get('colormap')!), { 10: [34, 197, 94, 255], 95: [45, 212, 191, 255] });
});

test('Sample traffic uses the tones of the legend', () => {
  const tones = new Set<string>(MAP_INFO_LAYERS.traffic.legend.map((row) => row.key));
  assert.ok(sampleTraffic().features.every((street) => tones.has(street.properties.tone) && street.geometry.coordinates.length > 1));
});

test('Sample data is only imported behind the prototype gate, so production leaves it out', () => {
  const source = readFileSync(new URL('../features/mapInfo/api.ts', import.meta.url), 'utf8');
  const imports = source.split('\n').filter((line) => /import\('\.\/sample/.test(line));
  assert.equal(imports.length, 3);
  for (const line of imports) assert.match(line, /SAMPLE_ALLOWED \? .+ : null/);
  for (const name of ['hooks.ts', 'MapInfoPanel.tsx', 'MapInfoPopup.tsx', 'draw.ts']) {
    assert.doesNotMatch(readFileSync(new URL(`../features/mapInfo/${name}`, import.meta.url), 'utf8'), /\.\/sample/, name);
  }
});
