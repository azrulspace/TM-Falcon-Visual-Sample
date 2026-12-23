/**
 * The span of the ticket data, read from the tickets themselves. Every date, year and "runs to"
 * label of the workspace comes from here, so new data moves them without a code change. Pure.
 */
import { animalTickets } from '../tickets.ts';

let first = '9999-12-31';
let last = '0000-01-01';
for (const ticket of animalTickets()) {
  if (ticket.date < first) first = ticket.date;
  if (ticket.date > last) last = ticket.date;
}

export const FIRST_DATE = first;
export const LAST_DATE = last;
export const FIRST_YEAR = Number(first.slice(0, 4));
export const LAST_YEAR = Number(last.slice(0, 4));

/** Months since January of the first year of data. */
export const monthIndex = (date: string) => (Number(date.slice(0, 4)) - FIRST_YEAR) * 12 + Number(date.slice(5, 7)) - 1;
export const yearOfMonth = (index: number) => FIRST_YEAR + Math.floor(index / 12);
export const daysInMonth = (index: number) => new Date(Date.UTC(FIRST_YEAR, index + 1, 0)).getUTCDate();

export const FIRST_MONTH = monthIndex(first);
export const LAST_MONTH = monthIndex(last);
/** Last day with data in the last month. */
export const LAST_DAY = Number(last.slice(8, 10));
/** The last month stops before its end, so it is drawn dashed and left out of year-on-year sums. */
export const LAST_MONTH_PARTIAL = LAST_DAY < daysInMonth(LAST_MONTH);
export const LAST_FULL_MONTH = LAST_MONTH_PARTIAL ? LAST_MONTH - 1 : LAST_MONTH;
/** Days with data in a month: the last month only up to its last day. */
export const daysWithData = (index: number) => (index === LAST_MONTH ? LAST_DAY : daysInMonth(index));

/** Every year in the data, oldest first. */
export const YEARS = Array.from({ length: LAST_YEAR - FIRST_YEAR + 1 }, (_, i) => String(FIRST_YEAR + i));

const LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] as const;
const ordinal = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`;
const longMonth = (index: number) => `${LONG[index % 12]} ${yearOfMonth(index)}`;

/** "January 2025 to 11 November 2026". */
export const RANGE_LABEL = `${longMonth(FIRST_MONTH)} to ${LAST_MONTH_PARTIAL ? `${LAST_DAY} ` : ''}${longMonth(LAST_MONTH)}`;
/** "Nov 2026 runs to the 11th", or null when the last month is complete. */
export const PARTIAL_NOTE = LAST_MONTH_PARTIAL ? `${LONG[LAST_MONTH % 12].slice(0, 3)} ${LAST_YEAR} runs to the ${ordinal(LAST_DAY)}` : null;
export const longMonthName = (index: number) => LONG[index % 12];
/** For the notes on the data: where it stops, and whether that month is complete. */
export const END_SENTENCE = `The data stops on ${LAST_DAY} ${longMonth(LAST_MONTH)}${LAST_MONTH_PARTIAL ? ', so that month is only partly there' : ''}.`;
