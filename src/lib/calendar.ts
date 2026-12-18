/**
 * Calendar days for date range pickers. A day is a YYYY-MM-DD string in MYT, so a range never
 * shifts with the time zone of the browser. Pure, no React.
 */

export interface DateRange {
  from: string;
  to: string;
}

/** A range while it is being picked: the end is empty until the second click. */
export interface RangePick {
  from: string;
  to: string | null;
}

export interface CalendarMonth {
  year: number;
  /** 1 to 12. */
  month: number;
}

const MYT_OFFSET_MS = 8 * 3_600_000;
const pad = (value: number) => String(value).padStart(2, '0');
const toDay = (date: Date) => `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
const fromDay = (day: string) => new Date(`${day}T00:00:00Z`);

export const WEEKDAY_LABELS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] as const;

/** The MYT day of an instant. */
export const mytDay = (instant: Date) => toDay(new Date(instant.getTime() + MYT_OFFSET_MS));

export function monthOf(day: string): CalendarMonth {
  const [year, month] = day.split('-').map(Number);
  return { year, month };
}

export function addMonths({ year, month }: CalendarMonth, count: number): CalendarMonth {
  const index = year * 12 + (month - 1) + count;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

/** Negative when `a` is before `b`, zero when they are the same month. */
export const compareMonths = (a: CalendarMonth, b: CalendarMonth) => a.year * 12 + a.month - (b.year * 12 + b.month);

export const monthLabel = ({ year, month }: CalendarMonth) =>
  new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(year, month - 1, 1)));

/** Weeks of a month from Sunday. Cells before the first and after the last day are null. */
export function monthWeeks({ year, month }: CalendarMonth): (string | null)[][] {
  const lead = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const length = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const cells: (string | null)[] = [
    ...Array<null>(lead).fill(null),
    ...Array.from({ length }, (_, index) => `${year}-${pad(month)}-${pad(index + 1)}`),
  ];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, week) => cells.slice(week * 7, week * 7 + 7));
}

/** The next state after a click: the first day opens a range, the second closes it in either order. */
export function pickDay(current: RangePick | null, day: string): RangePick {
  if (!current || current.to) return { from: day, to: null };
  return day < current.from ? { from: day, to: current.from } : { from: current.from, to: day };
}

export const isInRange = (day: string, range: RangePick | DateRange | null) =>
  Boolean(range && day >= range.from && day <= (range.to ?? range.from));

/** "17 Dec 2026", or "1 – 17 Dec 2026" and "29 Nov – 17 Dec 2026" for a longer range. */
export function rangeLabel({ from, to }: DateRange): string {
  const format = (day: string, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }).format(fromDay(day));
  const full = { day: 'numeric', month: 'short', year: 'numeric' } as const;
  if (from === to) return format(from, full);
  if (from.slice(0, 7) === to.slice(0, 7)) return `${format(from, { day: 'numeric' })} – ${format(to, full)}`;
  if (from.slice(0, 4) === to.slice(0, 4)) return `${format(from, { day: 'numeric', month: 'short' })} – ${format(to, full)}`;
  return `${format(from, full)} – ${format(to, full)}`;
}
