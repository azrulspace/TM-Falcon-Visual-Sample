/**
 * The one finding above the workspace charts. Each rule looks at the tickets of the current view
 * and proposes a pattern with its numbers and the view that investigates it; the strongest one is
 * shown, the others wait in the evidence panel. Thresholds live in PATTERN_CFG so the joint review
 * can agree when a pattern deserves a finding. Pure, reached by tests.
 */
import { FIRST_YEAR, LAST_FULL_MONTH, LAST_YEAR, longMonthName } from './range.ts';
import { ticketExchangeByCode } from '../places.ts';
import { median } from '../summary.ts';
import { exposureHours, groupKeyOf, PLACE_NOUN, placeDomain, placeLevel, rainOf, selectionScope, ticketsFor, type WsTicket } from './aggregate.ts';
import { BLOCK_HOURS, blockLabel, blockOf, COMPARES, filterChips, GROUPS, MEASURES, REPEAT_DAYS, sameQuery, type HistoryQuery, type Selection } from './query.ts';
import { DATA_SOURCES, type DataSources } from './sources.ts';
import { isRainy, RAIN_IDS } from './weather.ts';

const MONTH_LONG = Array.from({ length: 12 }, (_, m) => longMonthName(m));

/** What is known about the source files of two years, shown with a comparison of those years. */
export const SOURCE_YEAR_NOTES: Readonly<Record<string, string>> = {
  '2025-2026': 'TM filtered the 2025 and 2026 files differently, so part of the change may come from the files.',
};

export const PATTERN_CFG = {
  /** Below this many tickets no pattern is pointed out. */
  minTickets: 20,
  /** A group needs this many tickets of its own to be compared. */
  minGroup: 20,
  concentrationShare: 0.4,
  /** Share of tickets on elements with more than one ticket that counts as "the same elements keep failing". */
  repeatingShare: 0.5,
  peakRatio: 1.6,
  repeatRatio: 1.5,
  comparisonRatio: 1.3,
  yearRatio: 1.15,
  slowRatio: 1.3,
  /** A pattern about what the view already looks at wins over a stronger one elsewhere. */
  relevanceBoost: 2,
  /** Concentration: needs this many places, and compares the top share of them (at most `concentrationTopMax`). */
  concentrationMinPlaces: 5,
  concentrationTopShare: 0.1,
  concentrationTopMax: 5,
  /** Repeating elements: needs this many elements with a ticket. */
  elementsMinCount: 10,
} as const;

/** When a pattern answers the question the view asks. */
const RELEVANT: Record<string, (query: HistoryQuery) => boolean> = {
  concentration: (q) => q.groupBy === 'place' && q.measure === 'count',
  peak: (q) => q.groupBy === 'hour' || q.groupBy === 'weekday',
  repeat: (q) => q.measure === 'repeat',
  rain: (q) => q.groupBy === 'rain' || q.compare === 'rain2' || q.compare === 'rainBands' || q.measure === 'rate',
  year: (q) => q.groupBy === 'month' || q.compare === 'year',
  slow: (q) => q.measure === 'restore',
};
RELEVANT['rain-flat'] = RELEVANT.rain;
RELEVANT.elements = RELEVANT.concentration;

export const CAUSE_CAVEAT = 'This comparison alone cannot show that one causes the other.';
export const RAIN_CAVEAT = 'This comparison alone cannot show that rain caused the faults.';

export type PatternKind = 'concentration' | 'peak' | 'repeat' | 'comparison' | 'slow';
export interface Pattern {
  id: string;
  kind: PatternKind;
  sentence: string;
  evidence: Array<{ label: string; value: string }>;
  caveat?: string;
  apply: HistoryQuery;
  /** What Investigate will set, one line each. */
  changes: string[];
  /** Strength over its threshold; 1 means just at it. */
  score: number;
}

export interface PatternResult {
  state: 'empty' | 'few' | 'none' | 'found';
  count: number;
  top?: Pattern;
  others: Pattern[];
}

const pct = (part: number, whole: number) => Math.round((part / whole) * 100);
const times = (ratio: number) => `${(Math.round(ratio * 10) / 10).toFixed(1)} times`;
const hrs = (value: number) => `${(Math.round(value * 10) / 10).toFixed(1)} h`;

/** What changes between two queries, as short lines for the Investigate preview. */
export function describeChanges(from: HistoryQuery, to: HistoryQuery): string[] {
  const lines: string[] = [];
  if (from.measure !== to.measure) lines.push(`Measure: ${MEASURES.find((m) => m.value === to.measure)!.label.toLowerCase()}`);
  if (from.groupBy !== to.groupBy) lines.push(`Group by: ${GROUPS.find((g) => g.value === to.groupBy)!.label.toLowerCase()}`);
  if (from.window !== to.window) lines.push(`Weather window: ${to.window === 'day' ? 'whole day' : 'same hour'}`);
  if (from.compare !== to.compare) lines.push(`Compare: ${COMPARES.find((c) => c.value === to.compare)!.label.toLowerCase()}`);
  const before = new Map(filterChips(from.filters).map((chip) => [chip.id, chip.label]));
  const after = new Map(filterChips(to.filters).map((chip) => [chip.id, chip.label]));
  for (const [id, label] of after) if (before.get(id) !== label) lines.push(`Filter: ${label}`);
  for (const [id, label] of before) if (!after.has(id)) lines.push(`Remove filter: ${label}`);
  return lines;
}

function countBy(tickets: readonly WsTicket[], key: (t: WsTicket) => string) {
  const map = new Map<string, WsTicket[]>();
  for (const t of tickets) {
    const k = key(t);
    const list = map.get(k);
    if (list) list.push(t);
    else map.set(k, [t]);
  }
  return map;
}

function concentration(query: HistoryQuery, tickets: readonly WsTicket[]): Omit<Pattern, 'changes'> | null {
  const level = placeLevel(query.filters);
  const groups = [...countBy(tickets, (t) => groupKeyOf(t, query, 'place'))].sort((a, b) => b[1].length - a[1].length);
  if (groups.length < PATTERN_CFG.concentrationMinPlaces) return null;
  const k = Math.min(PATTERN_CFG.concentrationTopMax, Math.max(1, Math.ceil(groups.length * PATTERN_CFG.concentrationTopShare)));
  const held = groups.slice(0, k).reduce((sum, [, own]) => sum + own.length, 0);
  const share = held / tickets.length;
  if (share < PATTERN_CFG.concentrationShare) return null;
  const noun = PLACE_NOUN[level].toLowerCase();
  const [topKey, topTickets] = groups[0];
  const top = placeDomain(level, topKey);
  const filters = level === 'state' ? { ...query.filters, state: topKey } : level === 'exchange' ? { ...query.filters, exchange: topKey, state: ticketExchangeByCode(topKey)?.stateId ?? query.filters.state } : query.filters;
  return {
    id: 'concentration',
    kind: 'concentration',
    sentence: `${k} of ${groups.length} ${noun}s hold ${pct(held, tickets.length)}% of these tickets. ${top.label} leads with ${topTickets.length}.`,
    evidence: [
      { label: `Top ${k} ${noun}s`, value: `${held} tickets` },
      { label: `Other ${groups.length - k}`, value: `${tickets.length - held} tickets` },
      { label: 'Even spread would give them', value: `${pct(k, groups.length)}%` },
    ],
    apply: { ...query, groupBy: 'place', filters },
    score: share / PATTERN_CFG.concentrationShare,
  };
}

/** The brief's question: do the same few elements keep failing, or is it spread out? */
function elementShare(query: HistoryQuery, tickets: readonly WsTicket[]): Omit<Pattern, 'changes'> | null {
  if (query.filters.exchange) return null;
  const counts = [...countBy(tickets.filter((t) => t.element), (t) => t.element!).values()].map((own) => own.length);
  if (counts.length < PATTERN_CFG.elementsMinCount) return null;
  const all = counts.reduce((sum, n) => sum + n, 0);
  const multi = counts.filter((n) => n > 1);
  const held = multi.reduce((sum, n) => sum + n, 0);
  const share = held / all;
  const repeating = share >= PATTERN_CFG.repeatingShare;
  if (!repeating && !RELEVANT.elements(query)) return null;
  return {
    id: 'elements',
    kind: 'concentration',
    sentence: repeating
      ? `The same elements keep failing: ${multi.length.toLocaleString('en-US')} of ${counts.length.toLocaleString('en-US')} elements had more than one ticket, and they hold ${pct(held, all)}% of these tickets.`
      : `Spread out: only ${multi.length.toLocaleString('en-US')} of ${counts.length.toLocaleString('en-US')} elements had more than one ticket here, holding ${pct(held, all)}% of these tickets.`,
    evidence: [
      { label: 'Elements with more than one ticket', value: `${multi.length} of ${counts.length}` },
      { label: 'Their tickets', value: `${held} of ${all}` },
      { label: 'Most on one element', value: `${Math.max(...counts)} tickets` },
    ],
    apply: { ...query, measure: 'repeat', groupBy: 'place' },
    score: repeating ? share / PATTERN_CFG.repeatingShare : 1,
  };
}

/** The busiest of the heatmap's 3-hour blocks. Not when the hours are already narrowed: the answer would be the narrowing. */
function peak(query: HistoryQuery, selection: Selection, tickets: readonly WsTicket[]): Omit<Pattern, 'changes'> | null {
  if (query.filters.hours || selection.hour !== null) return null;
  const blocks = Array.from({ length: 24 / BLOCK_HOURS }, () => 0);
  tickets.forEach((t) => blocks[blockOf(t.hour) / BLOCK_HOURS]++);
  const top = blocks.indexOf(Math.max(...blocks));
  const best = top * BLOCK_HOURS;
  const held = blocks[top];
  const even = BLOCK_HOURS / 24;
  const ratio = held / tickets.length / even;
  if (ratio < PATTERN_CFG.peakRatio) return null;
  return {
    id: 'peak',
    kind: 'peak',
    sentence: `${blockLabel(best)} holds ${pct(held, tickets.length)}% of these tickets, ${times(ratio)} an even spread.`,
    evidence: [
      { label: blockLabel(best), value: `${held} tickets` },
      { label: 'Rest of the day', value: `${tickets.length - held} tickets` },
      { label: 'Even spread', value: `${Math.round(even * 1000) / 10}% per ${BLOCK_HOURS} hours` },
    ],
    apply: { ...query, groupBy: 'place', filters: { ...query.filters, hours: [best, best + BLOCK_HOURS] } },
    score: ratio / PATTERN_CFG.peakRatio,
  };
}

function repeatSpike(query: HistoryQuery, tickets: readonly WsTicket[]): Omit<Pattern, 'changes'> | null {
  if (query.filters.exchange) return null;
  const overall = tickets.filter((t) => t.repeat).length / tickets.length;
  if (!overall) return null;
  let best: { code: string; share: number; own: number; repeats: number } | null = null;
  for (const [code, own] of countBy(tickets, (t) => t.exchange)) {
    if (own.length < PATTERN_CFG.minGroup) continue;
    const repeats = own.filter((t) => t.repeat).length;
    const share = repeats / own.length;
    if (!best || share > best.share) best = { code, share, own: own.length, repeats };
  }
  if (!best || best.share / overall < PATTERN_CFG.repeatRatio) return null;
  return {
    id: 'repeat',
    kind: 'repeat',
    sentence: `At ${best.code}, ${pct(best.repeats, best.own)}% of tickets are repeat faults, against ${Math.round(overall * 100)}% across these tickets.`,
    evidence: [
      { label: `${best.code} repeat faults`, value: `${best.repeats} of ${best.own}` },
      { label: 'All these tickets', value: `${Math.round(overall * 100)}% repeat` },
      { label: 'Repeat fault', value: `same element, 1 to ${REPEAT_DAYS} days after another` },
    ],
    apply: { ...query, measure: 'repeat', groupBy: 'place', filters: { ...query.filters, exchange: best.code, state: ticketExchangeByCode(best.code)?.stateId ?? null } },
    score: best.share / overall / PATTERN_CFG.repeatRatio,
  };
}

/** Rainy against dry, as a rate: needs both weather and asset coverage, or there is no fair comparison. */
function rainComparison(query: HistoryQuery, selection: Selection, tickets: readonly WsTicket[], sources: DataSources): Omit<Pattern, 'changes'> | null {
  if (query.filters.rain.length || sources.weather === 'missing' || sources.coverage === 'missing') return null;
  const rainy = tickets.filter((t) => isRainy(rainOf(t, query.window))).length;
  const dry = tickets.filter((t) => rainOf(t, query.window) === 'none').length;
  if (rainy < PATTERN_CFG.minGroup || dry < PATTERN_CFG.minGroup) return null;
  const scope = selectionScope(query, selection, []);
  const rainyHours = exposureHours(query, { ...scope, bands: RAIN_IDS.filter(isRainy) });
  const dryHours = exposureHours(query, { ...scope, bands: ['none'] });
  if (!rainyHours || !dryHours) return null;
  const ratio = rainy / rainyHours / (dry / dryHours);
  const strength = Math.max(ratio, 1 / ratio);
  const window = query.window === 'day' ? 'days' : 'hours';
  const evidence = [
    { label: `Rainy ${window}`, value: `${rainy} tickets, ${((rainy / rainyHours) * 100_000).toFixed(1)} per 100,000 asset-hours` },
    { label: `Dry ${window}`, value: `${dry} tickets, ${((dry / dryHours) * 100_000).toFixed(1)} per 100,000 asset-hours` },
  ];
  if (strength < PATTERN_CFG.comparisonRatio) {
    // No difference is a finding too, when the view asks about rain.
    if (!RELEVANT.rain(query)) return null;
    const other = query.window === 'day' ? 'hour' : 'day';
    return {
      id: 'rain-flat',
      kind: 'comparison',
      sentence: `The fault rate barely changes with rain: ${((rainy / rainyHours) * 100_000).toFixed(1)} in rainy ${window} against ${((dry / dryHours) * 100_000).toFixed(1)} in dry ${window}, per 100,000 asset-hours.`,
      evidence,
      caveat: RAIN_CAVEAT,
      apply: query.compare === 'rain2' ? { ...query, window: other } : { ...query, measure: 'rate', compare: 'rain2', groupBy: query.groupBy === 'rain' ? 'place' : query.groupBy },
      score: 1,
    };
  }
  return {
    id: 'rain',
    kind: 'comparison',
    sentence: `The fault rate was ${times(strength)} as high in ${ratio > 1 ? 'rainy' : 'dry'} ${window} as in ${ratio > 1 ? 'dry' : 'rainy'} ${window}.`,
    evidence,
    caveat: RAIN_CAVEAT,
    apply: { ...query, measure: 'rate', compare: 'rain2', groupBy: query.groupBy === 'rain' ? 'place' : query.groupBy },
    score: strength / PATTERN_CFG.comparisonRatio,
  };
}

function yearChange(query: HistoryQuery, tickets: readonly WsTicket[]): Omit<Pattern, 'changes'> | null {
  // The same complete months of the last two years: January to the last full month of the newest year.
  const year = LAST_YEAR;
  const start = (year - FIRST_YEAR) * 12;
  const end = LAST_FULL_MONTH - start;
  if (year - 1 < FIRST_YEAR || end < 0) return null;
  const span = end === 0 ? MONTH_LONG[0] : `${MONTH_LONG[0]} to ${MONTH_LONG[end]}`;
  const before = tickets.filter((t) => t.month >= start - 12 && t.month <= end + start - 12).length;
  const afterSame = tickets.filter((t) => t.month >= start && t.month <= LAST_FULL_MONTH).length;
  if (before < PATTERN_CFG.minGroup || afterSame < PATTERN_CFG.minGroup) return null;
  const ratio = afterSame / before;
  const strength = Math.max(ratio, 1 / ratio);
  if (strength < PATTERN_CFG.yearRatio) return null;
  return {
    id: 'year',
    kind: 'comparison',
    sentence: `From ${span}, tickets ${ratio > 1 ? 'rose' : 'fell'} ${Math.abs(Math.round((ratio - 1) * 100))}% from ${year - 1} to ${year}.`,
    evidence: [
      { label: `${span} ${year - 1}`, value: `${before} tickets` },
      { label: `${span} ${year}`, value: `${afterSame} tickets` },
    ],
    caveat: [SOURCE_YEAR_NOTES[`${year - 1}-${year}`], CAUSE_CAVEAT].filter(Boolean).join(' '),
    apply: { ...query, groupBy: 'month', compare: 'year', filters: { ...query.filters, from: start - 12, to: LAST_FULL_MONTH } },
    score: strength / PATTERN_CFG.yearRatio,
  };
}

function slowRestores(query: HistoryQuery, tickets: readonly WsTicket[]): Omit<Pattern, 'changes'> | null {
  const overall = median(tickets.map((t) => t.restoreHours));
  if (!overall) return null;
  let best: { area: string; value: number; own: number } | null = null;
  for (const [area, own] of countBy(tickets, (t) => t.area)) {
    if (own.length < PATTERN_CFG.minGroup) continue;
    const value = median(own.map((t) => t.restoreHours));
    if (!best || value > best.value) best = { area, value, own: own.length };
  }
  if (!best || best.value / overall < PATTERN_CFG.slowRatio) return null;
  return {
    id: 'slow',
    kind: 'slow',
    sentence: `${best.area} tickets took ${hrs(best.value)} to restore (median), ${times(best.value / overall)} the ${hrs(overall)} of all these tickets.`,
    evidence: [
      { label: `${best.area} median`, value: `${hrs(best.value)} over ${best.own} tickets` },
      { label: 'All these tickets', value: hrs(overall) },
    ],
    apply: { ...query, measure: 'restore', groupBy: 'area' },
    score: best.value / overall / PATTERN_CFG.slowRatio,
  };
}

/** The finding of a view: empty, too few tickets, nothing that stands out, or the strongest pattern. */
export function findPatterns(query: HistoryQuery, selection: Selection, sources: DataSources = DATA_SOURCES): PatternResult {
  const tickets = ticketsFor(query, selection);
  if (!tickets.length) return { state: 'empty', count: 0, others: [] };
  if (tickets.length < PATTERN_CFG.minTickets) return { state: 'few', count: tickets.length, others: [] };
  const found = [concentration(query, tickets), elementShare(query, tickets), peak(query, selection, tickets), repeatSpike(query, tickets), rainComparison(query, selection, tickets, sources), yearChange(query, tickets), slowRestores(query, tickets)]
    .filter((p): p is Omit<Pattern, 'changes'> => p !== null && !sameQuery(p.apply, query))
    .map((p) => ({ ...p, changes: describeChanges(query, p.apply), score: p.score * (RELEVANT[p.id]?.(query) ? PATTERN_CFG.relevanceBoost : 1) }))
    .sort((a, b) => b.score - a.score);
  return found.length ? { state: 'found', count: tickets.length, top: found[0], others: found.slice(1) } : { state: 'none', count: tickets.length, others: [] };
}
