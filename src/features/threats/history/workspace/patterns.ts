/**
 * The one finding above the workspace charts. Each rule looks at the tickets of the current view
 * and proposes a pattern with its numbers and the view that investigates it; the strongest one is
 * shown, the others wait in the evidence panel. Thresholds live in PATTERN_CFG so the joint review
 * can agree when a pattern deserves a finding. Pure, reached by tests.
 */
import { ticketExchangeByCode } from '../places.ts';
import { median } from '../summary.ts';
import { exposureHours, groupKeyOf, PLACE_NOUN, placeDomain, placeLevel, rainOf, selectionScope, ticketsFor, type WsTicket } from './aggregate.ts';
import { COMPARES, filterChips, GROUPS, hourLabel, MEASURES, sameQuery, type HistoryQuery, type Selection } from './query.ts';
import { isRainy, RAIN_IDS } from './weather.ts';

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
  if (groups.length < 5) return null;
  const k = Math.min(5, Math.max(1, Math.ceil(groups.length * 0.1)));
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
  if (counts.length < 10) return null;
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

function peak(query: HistoryQuery, tickets: readonly WsTicket[]): Omit<Pattern, 'changes'> | null {
  if (query.filters.hours) return null;
  const hours = Array.from({ length: 24 }, () => 0);
  tickets.forEach((t) => hours[t.hour]++);
  let best = 0;
  for (let h = 1; h <= 21; h++) if (hours[h] + hours[h + 1] + hours[h + 2] > hours[best] + hours[best + 1] + hours[best + 2]) best = h;
  const held = hours[best] + hours[best + 1] + hours[best + 2];
  const ratio = held / tickets.length / (3 / 24);
  if (ratio < PATTERN_CFG.peakRatio) return null;
  return {
    id: 'peak',
    kind: 'peak',
    sentence: `The 3 hours from ${hourLabel(best)} hold ${pct(held, tickets.length)}% of these tickets, ${times(ratio)} an even spread.`,
    evidence: [
      { label: `${hourLabel(best)}–${hourLabel(best + 3)}`, value: `${held} tickets` },
      { label: 'Rest of the day', value: `${tickets.length - held} tickets` },
      { label: 'Even spread', value: '12.5% per 3 hours' },
    ],
    apply: { ...query, groupBy: 'place', filters: { ...query.filters, hours: [best, best + 3] } },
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
      { label: 'Repeat fault', value: 'same element, 1 to 90 days after another' },
    ],
    apply: { ...query, measure: 'repeat', groupBy: 'place', filters: { ...query.filters, exchange: best.code, state: ticketExchangeByCode(best.code)?.stateId ?? null } },
    score: best.share / overall / PATTERN_CFG.repeatRatio,
  };
}

function rainComparison(query: HistoryQuery, selection: Selection, tickets: readonly WsTicket[]): Omit<Pattern, 'changes'> | null {
  if (query.filters.rain.length) return null;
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
  // Compare the same months of both years only.
  // November 2026 stops on day 11, so both years run January to October.
  const before = tickets.filter((t) => t.month < 10).length;
  const afterSame = tickets.filter((t) => t.month >= 12 && t.month < 22).length;
  if (before < PATTERN_CFG.minGroup || afterSame < PATTERN_CFG.minGroup) return null;
  const ratio = afterSame / before;
  const strength = Math.max(ratio, 1 / ratio);
  if (strength < PATTERN_CFG.yearRatio) return null;
  return {
    id: 'year',
    kind: 'comparison',
    sentence: `From January to October, tickets ${ratio > 1 ? 'rose' : 'fell'} ${Math.abs(Math.round((ratio - 1) * 100))}% from 2025 to 2026.`,
    evidence: [
      { label: 'Jan to Oct 2025', value: `${before} tickets` },
      { label: 'Jan to Oct 2026', value: `${afterSame} tickets` },
    ],
    caveat: `TM filtered the 2025 and 2026 files differently, so part of the change may come from the files. ${CAUSE_CAVEAT}`,
    apply: { ...query, groupBy: 'month', compare: 'year', filters: { ...query.filters, from: 0, to: 21 } },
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
export function findPatterns(query: HistoryQuery, selection: Selection): PatternResult {
  const tickets = ticketsFor(query, selection);
  if (!tickets.length) return { state: 'empty', count: 0, others: [] };
  if (tickets.length < PATTERN_CFG.minTickets) return { state: 'few', count: tickets.length, others: [] };
  const found = [concentration(query, tickets), elementShare(query, tickets), peak(query, tickets), repeatSpike(query, tickets), rainComparison(query, selection, tickets), yearChange(query, tickets), slowRestores(query, tickets)]
    .filter((p): p is Omit<Pattern, 'changes'> => p !== null && !sameQuery(p.apply, query))
    .map((p) => ({ ...p, changes: describeChanges(query, p.apply), score: p.score * (RELEVANT[p.id]?.(query) ? PATTERN_CFG.relevanceBoost : 1) }))
    .sort((a, b) => b.score - a.score);
  return found.length ? { state: 'found', count: tickets.length, top: found[0], others: found.slice(1) } : { state: 'none', count: tickets.length, others: [] };
}
