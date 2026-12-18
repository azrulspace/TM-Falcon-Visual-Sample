import test from 'node:test';
import assert from 'node:assert/strict';
import { PREDICTIONS } from '../features/predictive/data.ts';
import { aboutTickets, average, backtest, buildPredictiveSearchParams, inPeriod, parsePredictiveUrlState, percent, periodName, placeForecasts, realCount, siteForecast } from '../features/predictive/model.ts';

const animal = PREDICTIONS.animal!;
const construction = PREDICTIONS.construction!;

test('the site figures of next month match staging', () => {
  const read = (data: typeof animal) => {
    const site = siteForecast(data, 'month', null);
    return [aboutTickets(site.mean), average(site.mean), site.low, site.high, percent(site.chance), site.servicesAtRisk, site.basedOn.tickets, site.distribution.map((bar) => `${bar.label}:${percent(bar.chance)}`).join(' ')];
  };
  assert.deepEqual(read(animal), ['About 1', '1.2', 0, 3, '69%', 83, 15, '0:31% 1:35% 2:21% 3:9% 4+:4%']);
  assert.deepEqual(read(construction), ['About 1', '1.3', 0, 3, '71%', 304, 17, '0:29% 1:35% 2:22% 3:10% 4+:5%']);
});

test('cabinet areas match staging: order, chance and risk step', () => {
  const read = (data: typeof animal) => placeForecasts(data, 'areas', 'month', null).map((place) => `${place.id} ${percent(place.chance)} ${place.tone}`);
  assert.deepEqual(read(animal), ['TPG_C022 10% most', 'TPG_C020A 8% most', 'TPG_C019 7% several', 'TPG_C022A 6% several', 'TPG_C016 5% several', 'TPG_C030 5% several']);
  assert.deepEqual(read(construction), ['TPG_C016 9% most', 'TPG_C019 7% several', 'TPG_C020 7% several', 'TPG_C022 7% several', 'TPG_C023 6% several', 'TPG_C022A 5% several']);
});

test('the top 10 streets match staging: chance next month and within a year', () => {
  const read = (data: typeof animal) => placeForecasts(data, 'streets', 'month', null).map((place) => `${percent(place.chance)} ${percent(place.year)}`);
  assert.deepEqual(read(animal), ['4% 41%', '4% 39%', '4% 38%', '3% 33%', '3% 27%', '2% 25%', '2% 22%', '1% 16%', '1% 15%', '1% 14%']);
  assert.deepEqual(read(construction), ['5% 46%', '4% 38%', '4% 37%', '3% 32%', '2% 26%', '2% 25%', '2% 21%', '2% 20%', '2% 19%', '2% 17%']);
});

test('the test on past months matches staging: 10 of 10 and 9 of 10, with Apr 2026 outside', () => {
  const tests = backtest(animal);
  assert.equal(tests.length, 10);
  assert.ok(tests.every((month) => month.inside && month.low === 0 && month.high === 3));
  const built = backtest(construction);
  assert.deepEqual(built.map((month) => month.high), [2, 2, 2, 2, 2, 3, 3, 3, 3, 3]);
  assert.deepEqual(built.filter((month) => !month.inside).map((month) => [month.month, month.tickets]), [[15, 4]]);
});

test('a past prediction uses only the 12 months before it, and shows what came when the file has it', () => {
  const site = siteForecast(animal, 'month', 12);
  assert.deepEqual([site.basedOn.tickets, site.basedOn.first, site.basedOn.last], [14, 0, 11]);
  assert.deepEqual(realCount(animal, 'month', 12), { tickets: 3 });
  assert.deepEqual(realCount(animal, 'quarter', 12), { tickets: 8 });
  assert.deepEqual(realCount(animal, 'quarter', 20), { tickets: null, reason: 'unfinished' });
  assert.deepEqual(realCount(animal, 'week', 12), { tickets: null, reason: 'weekly' });
});

test('a longer horizon never has a lower chance', () => {
  for (const data of [animal, construction]) {
    const [week, month, quarter] = (['week', 'month', 'quarter'] as const).map((horizon) => siteForecast(data, horizon, null));
    assert.ok(week.chance < month.chance && month.chance < quarter.chance);
    for (const site of [week, month, quarter]) assert.ok(Math.abs(site.distribution.reduce((total, bar) => total + bar.chance, 0) - 1) < 1e-9);
  }
});

test('the URL keeps the page state and drops what it does not know', () => {
  const state = { horizon: 'quarter', from: 14, level: 'streets', place: 'Jalan Balam' } as const;
  assert.deepEqual(parsePredictiveUrlState(buildPredictiveSearchParams(state)), state);
  assert.deepEqual(parsePredictiveUrlState(new URLSearchParams('horizon=day&from=2024-01')), { horizon: 'month', from: null, level: 'areas', place: null });
  assert.equal(periodName('quarter', 14), 'Mar to May 2026');
  assert.equal(inPeriod('month', null), 'in the next month');
  assert.equal(inPeriod('month', 12), 'in Jan 2026');
});

test('theft and vandalism has no source data, so nothing is invented', () => {
  assert.equal(PREDICTIONS.theft, undefined);
});
