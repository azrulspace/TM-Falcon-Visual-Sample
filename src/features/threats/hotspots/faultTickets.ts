/**
 * Fault tickets at TPG, as published by the FALCON PoC analysis (run 12 Dec 2026): 28 tickets
 * from 1 January 2025 to 11 November 2026, by cabinet and by feeder. Restore times in hours.
 */
export interface FaultRow {
  id: string;
  days: number;
  tickets: number;
  perYear: number;
  repeats: number;
  median: number;
  longest: number;
  overDay: number;
  services: number;
  /** YYYY-MM-DD, or null for the unassigned row. */
  last: string | null;
}

export interface FaultTable {
  rows: readonly FaultRow[];
  unassigned: FaultRow;
  reason: string;
}

export const FAULT_TICKETS = 28;
export const FAULT_SUMMARY = [
  { label: 'Tickets a year (28 in all)', value: '15.1' },
  { label: 'Typical gap between fault days', value: '20 days' },
  { label: 'Median restore (longest 46.5 h)', value: '3.1 h' },
  { label: 'Took more than a day', value: '2 of 28' },
  { label: 'Services cut (TM #MASS, summed)', value: '1,883' },
] as const;

const row = (id: string, days: number, tickets: number, perYear: number, repeats: number, median: number, longest: number, overDay: number, services: number, last: string | null): FaultRow => ({ id, days, tickets, perYear, repeats, median, longest, overDay, services, last });

export const TICKET_CABINETS: FaultTable = {
  rows: [
    row('TPG_C022', 2, 4, 2.2, 0, 3.7, 8.9, 0, 318, '2026-07-07'),
    row('TPG_C019', 2, 2, 1.1, 1, 23.9, 46.5, 1, 46, '2026-05-16'),
    row('TPG_C020A', 2, 2, 1.1, 1, 2.3, 3.0, 0, 47, '2025-03-24'),
    row('TPG_C037', 1, 1, 0.5, 0, 1.4, 1.4, 0, 9, '2026-11-07'),
    row('TPG_C035', 1, 1, 0.5, 0, 0.1, 0.1, 0, 18, '2026-09-27'),
    row('TPG_C008', 1, 1, 0.5, 0, 0.4, 0.4, 0, 23, '2026-09-19'),
    row('TPG_C002', 1, 1, 0.5, 0, 0.6, 0.6, 0, 126, '2025-11-15'),
    row('TPG_C030', 1, 1, 0.5, 0, 2.9, 2.9, 0, 63, '2025-09-27'),
    row('TPG_C018', 1, 1, 0.5, 0, 3.2, 3.2, 0, 31, '2025-08-23'),
    row('TPG_C022A', 1, 1, 0.5, 0, 0.2, 0.2, 0, 54, '2025-06-27'),
    row('TPG_C011', 1, 1, 0.5, 0, 17.1, 17.1, 0, 199, '2025-04-16'),
  ],
  unassigned: row('', 11, 12, 6.5, 10, 5.2, 45.9, 1, 949, null),
  reason: 'No cabinet on the ticket',
};

export const TICKET_FEEDERS: FaultTable = {
  rows: [
    row('TPG_F004', 4, 4, 2.2, 2, 2.2, 12.5, 0, 322, '2025-08-18'),
    row('TPG_F010', 3, 3, 1.6, 1, 1.2, 1.4, 0, 51, '2026-11-07'),
    row('TPG_F002', 3, 3, 1.6, 2, 1.2, 1.3, 0, 216, '2026-02-27'),
    row('TPG_F001', 3, 3, 1.6, 1, 2.9, 3.2, 0, 131, '2025-09-27'),
    row('TPG_F015', 2, 2, 1.1, 0, 7.5, 9.6, 0, 83, '2026-07-07'),
    row('TPG_F008', 2, 2, 1.1, 0, 46.2, 46.5, 2, 22, '2026-05-16'),
    row('TPG_F013', 2, 2, 1.1, 1, 4.6, 7.1, 0, 22, '2026-03-09'),
    row('TPG_F003', 1, 1, 0.5, 0, 0.4, 0.4, 0, 23, '2026-09-19'),
    row('TPG_F016', 1, 1, 0.5, 0, 4.4, 4.4, 0, 0, '2026-03-08'),
    row('TPG_F012', 1, 1, 0.5, 0, 8.9, 8.9, 0, 134, '2026-02-27'),
    row('TPG_F005', 1, 1, 0.5, 0, 5.9, 5.9, 0, 0, '2026-01-06'),
  ],
  unassigned: row('', 5, 5, 2.7, 4, 4.6, 17.1, 0, 879, null),
  reason: 'No feeder code on the ticket',
};

/** Code of a feeder on the Overview cables: TPG_F004 is drawn as F04, TPG_F001 as F01/F01. */
export const feederCableCode = (id: string) => {
  const short = `F${id.slice(-2)}`;
  return short === 'F01' ? 'F01/F01' : short;
};
