/** Small labels and helpers shared by History, Hotspots and the tests. Pure. */
import { ticketExchanges } from './places.ts';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec'] as const;

export function median(values: readonly number[]): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const half = sorted.length >> 1;
  return sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2;
}

/** "5.9 h" */
export const hoursLabel = (hours: number) => `${(Math.round(hours * 10) / 10).toFixed(1)} h`;
/** "8 Sept 2026" */
export const dateLabel = (date: string) => `${Number(date.slice(8))} ${MONTHS[Number(date.slice(5, 7)) - 1]} ${date.slice(0, 4)}`;

export const elementKind = (element: string) => (/_J$/.test(element) ? 'Junction' : /_F\d+$/.test(element) ? 'Feeder' : 'Other');

/** The exchanges of a state, or all of them, in code order. */
export const exchangesOf = (state: string | null) => ticketExchanges().filter((exchange) => !state || exchange.stateId === state);
