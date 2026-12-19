/**
 * The tickets of a filter over time: per month, week or day, and the hour and weekday counts of a
 * part of the week or the day. Pure, reached by tests.
 */
import { dateLabel, ticketsOf, ticketSummary, type TicketFilter } from './summary.ts';
import { dayNumber, LAST_DATA_DAY, monthIndexOf, weekdayOf } from './tickets.ts';

export type Grain = 'month' | 'week' | 'day';
export const GRAINS: ReadonlyArray<{ value: Grain; label: string }> = [
  { value: 'month', label: 'Monthly' },
  { value: 'week', label: 'Weekly' },
  { value: 'day', label: 'Daily' },
];

export interface SeriesPoint {
  key: string;
  /** Axis label; empty where there is no room for one. */
  label: string;
  title: string;
  value: number;
  /** The period is cut short, by the data or by the year. */
  partial: boolean;
  /** Year of a month, so the axis can group them. */
  group?: string;
  /** The month to open for the days of this period (YYYY-MM). */
  month: string;
}

/** A stretch of time one chart can show: every month, the weeks of a year, or the days of a month. */
export interface SeriesWindow {
  value: string;
  label: string;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] as const;
const DAY_MS = 86_400_000;
const LAST_DAY = `2026-11-${String(LAST_DATA_DAY).padStart(2, '0')}`;
const dateOf = (day: number) => new Date(day * DAY_MS).toISOString().slice(0, 10);
const monthKey = (index: number) => `${2025 + Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;

/** The exchanges whose tickets are kept one by one. Everywhere else a split finer than TM publishes is sample data. */
const LISTED = ['AAR', 'TPG'];
export const isSampleSplit = (filter: TicketFilter) => !filter.exchange || !LISTED.includes(filter.exchange);

/** The stretches to choose from, oldest first. Months need no choice: they all fit. */
export function seriesWindows(filter: TicketFilter, grain: Grain): SeriesWindow[] {
  if (grain === 'month') return [];
  if (grain === 'week') return (filter.year === 'both' ? ['2025', '2026'] : [filter.year]).map((year) => ({ value: year, label: year }));
  return Array.from({ length: monthIndexOf(LAST_DAY) + 1 }, (_, index) => monthKey(index))
    .filter((key) => filter.year === 'both' || key.startsWith(filter.year))
    .map((key) => ({ value: key, label: `${MONTHS[Number(key.slice(5)) - 1]} ${key.slice(0, 4)}` }));
}

/** The asked stretch when it exists, else the latest one. */
export const pickWindow = (windows: readonly SeriesWindow[], asked: string | null): string | null => (windows.find((item) => item.value === asked) ?? windows[windows.length - 1])?.value ?? null;

/** The points of one chart. Days and weeks with no ticket are kept, so a quiet spell stays visible. */
export function ticketSeries(filter: TicketFilter, grain: Grain, window: string | null): SeriesPoint[] {
  if (grain === 'month')
    return ticketSummary(filter).months.map((month) => {
      const year = month.title.slice(-4);
      const index = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].indexOf(month.title.slice(0, 3));
      return { key: month.title, label: month.title.slice(0, 3), title: month.title, value: month.value, partial: month.partial, group: year, month: `${year}-${String(index + 1).padStart(2, '0')}` };
    });
  const chosen = pickWindow(seriesWindows(filter, grain), window)!;
  const perDay = new Map<string, number>();
  for (const ticket of ticketsOf(filter)) if (ticket.date.startsWith(chosen)) perDay.set(ticket.date, (perDay.get(ticket.date) ?? 0) + 1);
  const [year, month] = [Number(chosen.slice(0, 4)), Number(chosen.slice(5) || 1)];
  const first = dayNumber(grain === 'week' ? `${year}-01-01` : `${chosen}-01`);
  const end = Math.round((grain === 'week' ? Date.UTC(year + 1, 0, 1) : Date.UTC(year, month, 1)) / DAY_MS) - 1;
  const last = Math.min(end, dayNumber(LAST_DAY));
  const points: SeriesPoint[] = [];
  if (grain === 'day') {
    for (let day = first; day <= last; day++) {
      const date = dateOf(day);
      points.push({ key: date, label: String(Number(date.slice(8))), title: dateLabel(date), value: perDay.get(date) ?? 0, partial: false, month: date.slice(0, 7) });
    }
    return points;
  }
  // Weeks start on Monday and stay inside the year, so the weeks of a year add up to the year.
  let labelled = '';
  for (let day = first; day <= last; ) {
    const stop = Math.min(day + 6 - weekdayOf(dateOf(day)), last);
    let value = 0;
    for (let at = day; at <= stop; at++) value += perDay.get(dateOf(at)) ?? 0;
    const [from, to] = [dateOf(day), dateOf(stop)];
    const name = MONTHS[Number(from.slice(5, 7)) - 1].slice(0, 3);
    points.push({ key: from, label: name === labelled ? '' : name, title: stop === day ? dateLabel(from) : `${dateLabel(from)} to ${dateLabel(to)}`, value, partial: stop - day < 6, month: from.slice(0, 7) });
    labelled = name;
    day = stop + 1;
  }
  return points;
}

export const DAY_GROUPS = [
  { value: 'all', label: 'Every day', days: [0, 1, 2, 3, 4, 5, 6] },
  { value: 'weekdays', label: 'Weekdays', days: [0, 1, 2, 3, 4] },
  { value: 'weekend', label: 'Weekend', days: [5, 6] },
] as const;
export type DayGroup = (typeof DAY_GROUPS)[number]['value'];

export const DAY_PARTS = [
  { value: 'all', label: 'All hours', from: 0, to: 24 },
  { value: 'night', label: 'Night, 00:00 to 06:00', from: 0, to: 6 },
  { value: 'morning', label: 'Morning, 06:00 to 12:00', from: 6, to: 12 },
  { value: 'afternoon', label: 'Afternoon, 12:00 to 18:00', from: 12, to: 18 },
  { value: 'evening', label: 'Evening, 18:00 to 24:00', from: 18, to: 24 },
] as const;
export type DayPart = (typeof DAY_PARTS)[number]['value'];

/** Alarms per hour on the chosen days of the week. */
export function hourCounts(filter: TicketFilter, group: DayGroup): number[] {
  const days: readonly number[] = DAY_GROUPS.find((item) => item.value === group)!.days;
  const counts = Array.from({ length: 24 }, () => 0);
  for (const ticket of ticketsOf(filter)) if (days.includes(weekdayOf(ticket.date))) counts[ticket.hour]++;
  return counts;
}

/** Alarms per weekday (Monday first) in the chosen part of the day. */
export function weekdayCounts(filter: TicketFilter, part: DayPart): number[] {
  const { from, to } = DAY_PARTS.find((item) => item.value === part)!;
  const counts = Array.from({ length: 7 }, () => 0);
  for (const ticket of ticketsOf(filter)) if (ticket.hour >= from && ticket.hour < to) counts[weekdayOf(ticket.date)]++;
  return counts;
}
