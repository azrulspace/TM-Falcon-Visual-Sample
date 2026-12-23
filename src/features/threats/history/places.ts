/**
 * Places of the national fibre ticket analysis: the 16 states with their published figures, and
 * the 649 exchanges that had animal tickets. Staging shows the first eight exchanges of the list
 * and names a few more; every other exchange is sample data that keeps the published totals
 * (10,103 tickets, 46% in the top 65 exchanges, 8 in the middle one).
 */

export interface TicketState {
  id: string;
  name: string;
  tickets: number;
  /** Median hours from alarm to restoration. */
  medianRestore: number;
  /** Median days between days with a ticket. */
  gapDays: number;
  /** TM areas in the state, used to name its exchanges. */
  areas: readonly string[];
}

/** The states as published, most animal tickets first. */
export const TICKET_STATES: readonly TicketState[] = [
  { id: 'sabah', name: 'Sabah', tickets: 2778, medianRestore: 12.0, gapDays: 1, areas: ['Kota Kinabalu', 'Keningau', 'Beaufort', 'Sandakan', 'Tawau', 'Lahad Datu', 'Kudat', 'Ranau', 'Papar'] },
  { id: 'selangor', name: 'Selangor', tickets: 1236, medianRestore: 4.5, gapDays: 1, areas: ['Klang', 'Kajang', 'Petaling Jaya', 'Shah Alam', 'Kuala Langat', 'Rawang', 'Sepang', 'Kuala Selangor', 'Gombak'] },
  { id: 'sarawak', name: 'Sarawak', tickets: 1008, medianRestore: 8.0, gapDays: 1, areas: ['Kuching', 'Miri', 'Sibu', 'Bintulu', 'Sarikei', 'Sri Aman', 'Limbang', 'Kapit'] },
  { id: 'pahang', name: 'Pahang', tickets: 965, medianRestore: 5.5, gapDays: 1, areas: ['Teruntum', 'Temerloh', 'Bentong', 'Raub', 'Kuala Lipis', 'Pekan', 'Jerantut', 'Rompin'] },
  { id: 'perak', name: 'Perak', tickets: 880, medianRestore: 3.7, gapDays: 1, areas: ['Ipoh', 'Taiping', 'Teluk Intan', 'Manjung', 'Kuala Kangsar', 'Batu Gajah', 'Tapah'] },
  { id: 'kelantan', name: 'Kelantan', tickets: 690, medianRestore: 5.9, gapDays: 1, areas: ['Kota Bharu', 'Pasir Mas', 'Tanah Merah', 'Kuala Krai', 'Machang', 'Gua Musang'] },
  { id: 'kedah', name: 'Kedah', tickets: 622, medianRestore: 5.0, gapDays: 1, areas: ['Alor Setar & Jitra', 'Sungai Petani', 'Kulim', 'Baling', 'Langkawi'] },
  { id: 'johor', name: 'Johor', tickets: 554, medianRestore: 4.5, gapDays: 1, areas: ['Nusajaya & Pontian', 'Senai & Kulai', 'Kluang & Mersing', 'Muar', 'Batu Pahat', 'Segamat'] },
  { id: 'negeri-sembilan', name: 'Negeri Sembilan', tickets: 357, medianRestore: 5.5, gapDays: 2, areas: ['Ns Timur', 'Seremban', 'Port Dickson', 'Nilai'] },
  { id: 'terengganu', name: 'Terengganu', tickets: 258, medianRestore: 4.5, gapDays: 2, areas: ['Kuala Terengganu', 'Kemaman', 'Dungun', 'Besut'] },
  { id: 'pulau-pinang', name: 'Pulau Pinang', tickets: 215, medianRestore: 4.4, gapDays: 2, areas: ['Georgetown', 'Bayan Lepas', 'Butterworth', 'Nibong Tebal'] },
  { id: 'melaka', name: 'Melaka', tickets: 183, medianRestore: 4.6, gapDays: 3, areas: ['Melaka Utara', 'Melaka Tengah', 'Jasin'] },
  { id: 'kuala-lumpur', name: 'Kuala Lumpur', tickets: 176, medianRestore: 3.8, gapDays: 3, areas: ['Kepong', 'Cheras', 'Bangsar', 'Setapak'] },
  { id: 'perlis', name: 'Perlis', tickets: 138, medianRestore: 4.5, gapDays: 4, areas: ['Kangar', 'Padang Besar'] },
  { id: 'labuan', name: 'Labuan', tickets: 29, medianRestore: 6.1, gapDays: 20, areas: ['Labuan'] },
  { id: 'putrajaya', name: 'Putrajaya', tickets: 14, medianRestore: 4.3, gapDays: 26, areas: ['Putrajaya'] },
];

export interface TicketExchange {
  code: string;
  /** TM area, shown next to the code. */
  area: string;
  stateId: string;
  tickets: number;
}

/** Tickets per exchange, from the most to the fewest, as [tickets, number of exchanges]. */
const SIZE_RUNS: ReadonlyArray<readonly [number, number]> = [
  [246, 1], [196, 1], [186, 1], [176, 1], [167, 1], [158, 1], [141, 1], [126, 1], [112, 1], [106, 1], [98, 1], [93, 1], [87, 1], [83, 1], [78, 1], [74, 1],
  [69, 1], [66, 1], [63, 1], [59, 3], [58, 3], [57, 6], [56, 5], [55, 3], [54, 1], [53, 2], [52, 1], [51, 1], [50, 1], [49, 1], [48, 2], [47, 1], [45, 2],
  [44, 1], [43, 1], [42, 2], [41, 1], [40, 2], [39, 2], [38, 2], [37, 2], [36, 1], [35, 3], [34, 5], [33, 5], [32, 2], [31, 4], [30, 3], [29, 4], [28, 4],
  [27, 4], [26, 4], [25, 4], [24, 5], [23, 4], [22, 5], [21, 5], [20, 6], [19, 6], [18, 6], [17, 7], [16, 7], [15, 8], [14, 9], [13, 11], [12, 12], [11, 17],
  [10, 27], [9, 58], [8, 51], [7, 51], [6, 49], [5, 48], [4, 47], [3, 44], [2, 41], [1, 18],
];

/** Tickets of each of the 649 exchanges, from the most to the fewest. */
export const EXCHANGE_SIZES: readonly number[] = SIZE_RUNS.flatMap(([tickets, count]) => Array.from({ length: count }, () => tickets));

/** Exchanges that staging names. `tickets` must be one of the sizes above. */
const NAMED: ReadonlyArray<readonly [code: string, area: string, stateId: string, tickets: number]> = [
  ['AAR', 'Teruntum', 'pahang', 8],
  ['AB', 'Nusajaya & Pontian', 'johor', 22],
  ['ABN', 'Senai & Kulai', 'johor', 31],
  ['ABU', 'Melaka Utara', 'melaka', 9],
  ['AG', 'Melaka Utara', 'melaka', 12],
  ['AH', 'Kluang & Mersing', 'johor', 17],
  ['AHK', 'Alor Setar & Jitra', 'kedah', 26],
  ['AHN', 'Ns Timur', 'negeri-sembilan', 13],
  ['TPG', 'Kuala Langat', 'selangor', 28],
  ['KGU', 'Keningau', 'sabah', 246],
  ['TNM', 'Keningau', 'sabah', 196],
  ['KKI', 'Kota Kinabalu', 'sabah', 186],
  ['BFT', 'Beaufort', 'sabah', 176],
  ['KBD', 'Kota Kinabalu', 'sabah', 167],
  ['BEN', 'Beaufort', 'sabah', 126],
  ['TH', 'Tawau', 'sabah', 112],
  ['MAG', 'Papar', 'sabah', 106],
  ['KIN', 'Gombak', 'selangor', 30],
  ['KE', 'Kajang', 'selangor', 24],
  ['TNP', 'Petaling Jaya', 'selangor', 19],
  ['WMU', 'Gombak', 'selangor', 16],
  ['KRT', 'Petaling Jaya', 'selangor', 14],
  ['KLV', 'Klang', 'selangor', 21],
  ['MLB', 'Kuala Langat', 'selangor', 11],
];

/** A short code from the letters of an area: its first letter, then later letters in order. */
function* codesOf(area: string): Generator<string> {
  const letters = area.toUpperCase().replace(/[^A-Z]/g, '');
  const rest = [...new Set(letters.slice(1))];
  for (let i = 0; i < rest.length; i++) for (let j = i + 1; j < rest.length; j++) yield letters[0] + rest[i] + rest[j];
  for (let i = rest.length - 1; i > 0; i--) for (let j = i - 1; j >= 0; j--) yield letters[0] + rest[i] + rest[j];
}

let built: TicketExchange[] | null = null;

/** Every exchange with animal tickets, in code order. Sizes add up to the published state totals. */
export function ticketExchanges(): readonly TicketExchange[] {
  if (built) return built;
  const sizes = [...EXCHANGE_SIZES];
  const left = new Map(TICKET_STATES.map((state) => [state.id, state.tickets]));
  const used = new Set<string>();
  const list: TicketExchange[] = NAMED.map(([code, area, stateId, tickets]) => {
    sizes.splice(sizes.indexOf(tickets), 1);
    left.set(stateId, left.get(stateId)! - tickets);
    used.add(code);
    return { code, area, stateId, tickets };
  });
  const codes = new Map(TICKET_STATES.flatMap((state) => state.areas.map((area) => [`${state.id}:${area}`, codesOf(area)] as const)));
  const turn = new Map<string, number>();
  const nextCode = (state: TicketState): [string, string] => {
    for (;;) {
      const index = turn.get(state.id) ?? 0;
      turn.set(state.id, index + 1);
      const area = state.areas[index % state.areas.length];
      const code = codes.get(`${state.id}:${area}`)!.next().value as string | undefined;
      // The first eight codes of the list are the ones staging shows, so a sample code sorts after them.
      if (code && !used.has(code) && code > 'AI') {
        used.add(code);
        return [code, area];
      }
    }
  };
  // The next largest exchange goes to the state with the most tickets still to place.
  for (const tickets of sizes) {
    const state = TICKET_STATES.reduce((best, item) => (left.get(item.id)! > left.get(best.id)! ? item : best));
    left.set(state.id, left.get(state.id)! - tickets);
    const [code, area] = nextCode(state);
    list.push({ code, area, stateId: state.id, tickets });
  }
  return (built = list.sort((a, b) => (a.code < b.code ? -1 : 1)));
}

export const ticketStateById = (id: string | null | undefined) => TICKET_STATES.find((state) => state.id === id);
let byCode: Map<string, TicketExchange> | null = null;
export const ticketExchangeByCode = (code: string | null | undefined) => (code ? (byCode ??= new Map(ticketExchanges().map((exchange) => [exchange.code, exchange]))).get(code) : undefined);
