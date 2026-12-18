/**
 * The prediction of staging (17 Dec 2026), as published for animal and construction fault tickets at
 * Teluk Panglima Garang. The screens we received do not cover theft and vandalism, so it has no entry.
 */
import type { ThreatId } from '../threats/types.ts';

export const PREDICTIVE_SITE = { name: 'Teluk Panglima Garang', code: 'TPG' } as const;
/** Distribution cable (FDCBL) in all cabinet areas, and streets with cable. */
export const CABLE_KM = 844;
export const STREETS_WITH_CABLE = 692;
/** The last day in the ticket file. */
export const LAST_TICKET_DAY = '11 Nov 2026';

/** Month 0 is Jan 2025. The last month of the file is not finished. */
export const PARTIAL_MONTH = 22;
/** The first month the prediction was tested on, Jan 2026. */
export const FIRST_TEST_MONTH = 12;

export interface CabinetArea {
  code: string;
  /** Distribution cable in the area, every line counted. */
  km: number;
  points: number;
}

/** The cabinet areas staging lists for either threat. */
export const CABINET_AREAS: readonly CabinetArea[] = [
  { code: 'TPG_C016', km: 58.4, points: 99 },
  { code: 'TPG_C019', km: 48.9, points: 100 },
  { code: 'TPG_C020', km: 46.6, points: 108 },
  { code: 'TPG_C022', km: 45.7, points: 93 },
  { code: 'TPG_C023', km: 41.5, points: 95 },
  { code: 'TPG_C022A', km: 35.7, points: 96 },
  { code: 'TPG_C020A', km: 35.0, points: 77 },
  { code: 'TPG_C030', km: 28.0, points: 50 },
];

export interface StreetFacts {
  name: string;
  roadKm: number;
  cableKm: number;
  /** Cabinet areas the street crosses, as far as staging shows them. */
  areas: readonly string[];
  /** True when staging cuts the list off. */
  moreAreas?: boolean;
}

const tpg = (codes: string) => codes.split(' ').map((code) => `TPG_${code}`);
const STREETS: Readonly<Record<string, StreetFacts>> = Object.fromEntries(
  (
    [
      ['Jalan Balam', 2.3, 25.4, 'C022 C022A C007A C040', true],
      ['Jalan Merbuk', 3.9, 26.1, 'C022 C008A C007A C043', true],
      ['Jalan Kampung Medan', 4.0, 33.3, 'C016 C020 C020A C030', true],
      ['Jalan Manggis', 2.9, 20.9, 'C030 C020 C020A C016', true],
      ['Jalan Pipit', 2.1, 16.3, 'C008A C008 C022 C040', true],
      ['Jalan Batu 7 Sijangkang', 2.1, 15.5, 'C019 C019A C006 C006A', false],
      ['Lorong Jalak', 2.6, 12.9, 'C022 C007 C022A C023', true],
      ['Jalan Teluk Mengkuang', 2.9, 12.5, 'C010 C026 C009A', false],
      ['Jalan Murai (2)', 1.4, 7.3, 'C022 C022A C023 C040', false],
      ['Jalan Berjaya (1)', 1.2, 7.3, 'C020A C020 C006', false],
      ['Jalan Waja', 2.1, 11.4, 'C016 C001 C016A C030', false],
      ['Jalan Aman (1)', 1.4, 10.1, 'C016 C016A', false],
    ] as const
  ).map(([name, roadKm, cableKm, areas, moreAreas]) => [name, { name, roadKm, cableKm, areas: tpg(areas), moreAreas }]),
);

export interface PredictionData {
  /** "animal" in "animal fault tickets". */
  noun: string;
  /** "an animal" in "an animal fault ticket". */
  withArticle: string;
  /** Tickets per month from Jan 2025, the last one not finished. */
  months: readonly number[];
  /** Gamma prior as tickets and months, set so the model gives the averages staging prints. */
  prior: { tickets: number; months: number };
  /** Customer services a ticket cuts (TM's #MASS): the typical ticket and the mean. */
  servicesTypical: number;
  servicesMean: number;
  /**
   * Chance next month per area where past tickets moved it, read from the printed percent and the
   * length of its bar. Without it an area takes its share of the cable.
   */
  areaChance?: Readonly<Record<string, number>>;
  /** The top 10 streets with their printed chance within a year. */
  streets: ReadonlyArray<{ street: StreetFacts; year: number }>;
  /** Step 3 of the method. */
  areaHistory: string;
}

const streets = (rows: ReadonlyArray<readonly [name: string, year: number]>) => rows.map(([name, year]) => ({ street: STREETS[name], year }));

export const PREDICTIONS: Readonly<Partial<Record<ThreatId, PredictionData>>> = {
  animal: {
    noun: 'animal',
    withArticle: 'an animal',
    months: [0, 1, 1, 2, 1, 1, 2, 2, 2, 0, 2, 0, 3, 3, 2, 0, 2, 0, 1, 0, 2, 0, 1],
    prior: { tickets: 0.45, months: 0.52 },
    servicesTypical: 24,
    servicesMean: 67,
    areaChance: { TPG_C022: 0.0955, TPG_C020A: 0.0792, TPG_C019: 0.0743, TPG_C022A: 0.0597, TPG_C016: 0.0538, TPG_C030: 0.0496 },
    streets: streets([
      ['Jalan Balam', 0.41],
      ['Jalan Merbuk', 0.39],
      ['Jalan Kampung Medan', 0.38],
      ['Jalan Manggis', 0.33],
      ['Jalan Pipit', 0.27],
      ['Jalan Batu 7 Sijangkang', 0.25],
      ['Lorong Jalak', 0.22],
      ['Jalan Teluk Mengkuang', 0.16],
      ['Jalan Murai (2)', 0.15],
      ['Jalan Berjaya (1)', 0.14],
    ]),
    areaHistory:
      '16 tickets name a cabinet; on one cabinet within a day they count as one incident, which leaves 13. An area with more past incidents than its cable share gets a higher chance, and one with fewer a lower chance. A few incidents are weak evidence, so the change stays small.',
  },
  construction: {
    noun: 'construction',
    withArticle: 'a construction',
    months: [1, 0, 0, 1, 0, 1, 0, 0, 0, 1, 4, 2, 1, 0, 0, 4, 2, 1, 2, 0, 0, 1, 0],
    prior: { tickets: 0.19, months: 1.28 },
    servicesTypical: 74,
    servicesMean: 235,
    streets: streets([
      ['Jalan Kampung Medan', 0.46],
      ['Jalan Merbuk', 0.38],
      ['Jalan Balam', 0.37],
      ['Jalan Manggis', 0.32],
      ['Jalan Pipit', 0.26],
      ['Jalan Batu 7 Sijangkang', 0.25],
      ['Lorong Jalak', 0.21],
      ['Jalan Teluk Mengkuang', 0.2],
      ['Jalan Waja', 0.19],
      ['Jalan Aman (1)', 0.17],
    ]),
    areaHistory: 'No ticket of this cause names a cabinet, so every area keeps its cable share.',
  },
};

export const TICKET_SOURCE = 'NTT FIBER 2025.xlsx and NTT FIBER 2026.xlsx (exchange, cause, alarm start, #MASS), NEPS cabinets of the animal tickets';
export const CABLE_SOURCE = 'NEPS FDCBL cables, cabinet areas (zones:build) and street zones (streets:import), built 14 Dec 2026';

export const LIMITS: readonly string[] = [
  'It predicts tickets TM records, not damage or camera events. Tickets with cause Unknown are left out, so every cause is undercounted.',
  'Tickets carry a cabinet, not a GPS point. A street figure is a share of its cabinet areas, not a ticket seen on that street.',
  `The ticket file stops on ${LAST_TICKET_DAY}. A new TM export and a rebuild of the files bring it up to date.`,
  'Tickets with a feeder and no cabinet may be on feeder cable. Then the area rates are too high by up to their share of the tickets.',
  'Services cut counts mass-market services only, not business circuits. No asset holds a customer count.',
];
