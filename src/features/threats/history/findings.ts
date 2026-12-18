/**
 * Findings across Malaysia: the eight published findings of the FALCON PoC analysis, word for
 * word. They cover the whole country, so no filter changes them. The figure of each finding is in
 * FindingFigures.tsx.
 */
import { EXCHANGE_SIZES } from './places.ts';

export type FindingId = 'growth' | 'repeat' | 'concentration' | 'daylight' | 'restore' | 'rural' | 'weather' | 'holidays';

export interface Finding {
  id: FindingId;
  title: string;
  text: string;
  /** How it was counted. */
  method: string;
  source: string;
}

const TM = 'TM NTT FIBER 2025 and 2026';

export const FINDINGS: readonly Finding[] = [
  {
    id: 'growth',
    title: "More animal tickets in 2026, but we can't call it a rise yet",
    text: 'From January to October, animal and rodent tickets went from 4,070 in 2025 to 5,029 in 2026 (+23.6%). All fibre tickets grew 17.9% over the same months (14,007 to 16,510), so the animal share only moved from 29.1% to 30.5%.',
    method:
      "We counted distinct tickets by alarm date (or created date when the alarm is missing), using TM's own cause labels. TM filtered the two files a bit differently (2025 by CKC Group, 2026 by Domain and Severity), so some of the jump could just be the files. Better labelling isn't the reason, since tickets with no cause actually went up, from 44.6% to 46.8%. Another year of data would settle it.",
    source: `${TM}: Type of Incident and alarm start time`,
  },
  {
    id: 'repeat',
    title: 'The element that just had an animal fault is the likeliest to have another',
    text: "When an animal damages a network element (a cable or cabinet), there's a 40% chance the same element is hit again within 90 days. Other elements in the same exchange are hit less often over those 90 days: 25% for ones that have had animal damage before, and 20% for ones that have had any fault before. So after a fault, the element that just broke is the first place to look. It depends on the cable: feeder cables, from the exchange to a cabinet, were hit again 43% of the time, and junction cables between exchanges 28%. After a fault on an overhead stretch the element was hit again 44% of the time, against 32% after one underground.",
    method:
      "Based on 8,273 fault days that have a full 90 days of data after them. 'Before' means before the day of the fault. It shows which elements are fault-prone, not that one fault causes the next. An element is TM's NE ID, often a whole feeder cable, and a long cable picks up repeats more easily. Cable type comes from the NE ID: a feeder is named after its exchange and number (TPG_F004), a junction cable after the two exchanges it joins (KLV-MLB48C_J); 6% of animal tickets fit neither, and feeders and junction cables are each compared only with others of their own type (feeder: 31% with past animal damage, 29% with any past fault; junction: 14% with past animal damage, 12% with any past fault). Overhead or underground is the placement on the ticket of the fault that starts the 90 days; the element's next fault counts wherever it was logged, since 52% of elements with repeats are logged as overhead on some tickets and underground on others. Tickets name the feeder, not the span, so the cable from a cabinet to a street box or a home can't be told apart yet.",
    source: `${TM}: NE ID, exchange and alarm start time`,
  },
  {
    id: 'concentration',
    title: 'A small part of the network has most of the animal faults',
    text: 'Animal faults are spread very unevenly. Of the 649 exchanges that had any, the 65 with the most animal tickets (the top 10%) have 4,614 of the 10,103 animal tickets (46%), and just 78 exchanges account for half. The top five are all in Sabah, led by KGU with 246. Single network elements look the same: 1,968 of the 4,570 elements hit by animals were hit more than once, and they have 74% of the animal tickets. So a short list of exchanges and elements covers most of the problem, and that is where deterrents would do the most.',
    method:
      "Distinct animal tickets per exchange and per NE ID, January 2025 to 11 November 2026. These are raw counts, not adjusted for how much network each exchange has, so a big exchange will log more faults. An element is TM's NE ID, often a whole feeder cable, so a long cable collects more faults.",
    source: `${TM}: exchange and NE ID`,
  },
  {
    id: 'daylight',
    title: 'Animal faults happen in daylight, theft leans to the small hours',
    text: '71% of animal faults start between 06:00 and 18:00, peaking at 07:00 and again late morning. Only 11% start between midnight and 06:00, compared with 32% of theft faults.',
    method: 'Hour of the alarm, local time. The alarm is when the fibre went down, not when someone reported it.',
    source: `${TM}: alarm start time`,
  },
  {
    id: 'restore',
    title: 'Animal faults get fixed faster, but there are a lot of them',
    text: 'A typical animal fault took 5.9 hours to restore (median), compared with 7.9 for theft and 9.5 for construction. There are so many of them that they still add up to 28% of all outage hours, and they cut mass-market services 512,637 times.',
    method:
      "Restore time is TM's Duration 2, from the alarm to restoration. Outage hours just add up each ticket's restore time; they aren't weighted by customers. Service cuts add up TM's #MASS per ticket, so a service cut twice is counted twice. Tickets with a missing or negative duration are left out.",
    source: `${TM}: Duration 2 (Alarm Start) and #MASS`,
  },
  {
    id: 'rural',
    title: 'Rural animal faults stay down longer',
    text: 'In rural areas a typical animal fault took 8.5 hours to restore, against 5.9 in suburban areas and 5.0 in towns. 14% of rural ones took more than a day, compared with 12% suburban and 8% urban.',
    method: "Uses TM's Urban/Sub/Rural field for the node. The tickets don't tell us why. TM's prolonged-reason field mostly says crew availability, in towns and the countryside alike.",
    source: `${TM}: Duration 2 (Alarm Start) and Urban/Sub/Rural`,
  },
  {
    id: 'weather',
    title: "Rain and wind don't drive animal faults",
    text: "Animal faults barely change with the weather. Days with 30 mm or more of rain had 2% more animal faults than dry days, and lighter rain made no clear difference. Windy days, with gusts of 37–48 km/h, had 7% fewer than calm days, and the windiest days, above 48 km/h, 7% fewer. All of these are small enough to be chance. The same weather does cause other damage: natural-disaster faults such as fallen trees roughly double on heavy-rain days, rise 37% on windy days and rise about 2.6-fold the day after the strongest gusts. So the weather data works; rodents just don't follow it.",
    method:
      "Daily rainfall is CHIRPS v3, which blends rain gauges with satellite estimates on a 0.05° grid (about 5 km), averaged over the 3 × 3 cells around each exchange. Gusts are each day's strongest at 10 m from ECMWF's IFS analysis (Open-Meteo archive) for the 0.25° cell holding each exchange. We fitted Poisson models of faults per exchange and day, with the weather on the day and the day before, exchange, month and weekday effects and exchange-clustered errors; the wind model holds rain constant. Calm days are the calmer half (gusts below 28 km/h), windy days the top 10% and the windiest the top 1%. Likely ranges (95% intervals) for animal faults: heavy rain from 9% fewer to 14% more, windy days from 15% fewer to 2% more, windiest days from 29% fewer to 22% more. Natural-disaster faults are the check that the data can see weather damage: on heavy-rain days they are 1.5 to 3.0 times as common. An earlier run with coarser ERA5 rainfall (0.25°) couldn't see that, and gave a similar answer for animal faults. The day-after rise after the strongest gusts rests on 16 tickets, so its size is rough. CHIRPS days run 08:00 to 08:00 Malaysian time, and its daily split of each five-day total is estimated, so single days are approximate. The month effects soak up seasons and trend, so this says nothing about the year-on-year change.",
    source: `CHIRPS v3 daily rainfall (Climate Hazards Center, UC Santa Barbara) and ECMWF IFS daily wind gusts (Open-Meteo), with ${TM}`,
  },
  {
    id: 'holidays',
    title: 'Construction faults nearly halve on public holidays',
    text: 'On public holidays, construction and vehicle faults were 43% fewer than on an ordinary working day, and 58% fewer in the Hari Raya and Chinese New Year weeks, when sites close. Faults with no known cause fell 28% too, much like construction and far more than animal faults (10% fewer). So many of the 15,644 unknown-cause tickets are probably digging or vehicle damage rather than animals.',
    method:
      "Each exchange takes its own state's gazetted public holidays (Python holidays package), counted only when they fall on a working day. Festive weeks are the other working days from 3 days before to 4 days after the first day of Hari Raya Aidilfitri and Chinese New Year. We fitted a Poisson model of faults per exchange and day, January 2025 to October 2026, with exchange and month effects, weekday effects per weekend group (Kedah, Kelantan and Terengganu rest on Friday and Saturday) and exchange-clustered errors. Likely ranges (95% intervals) on holidays: construction 29% to 55% fewer, unknown cause 21% to 35% fewer, animal from 19% fewer to 1% more. Part of each drop may be fewer staff logging faults on holidays; the small animal dip gives a rough idea of that effect, well short of the construction drop. Theft and natural-disaster faults showed no clear change. A confirmed cause on every ticket would show how much of the unknown group is third-party damage.",
    source: `${TM}: Type of Incident, exchange and alarm start time; Malaysian public holidays by state (Python holidays package)`,
  },
];

export const READ_WITH_CARE: readonly string[] = [
  "Causes are TM's own labels, and almost half the tickets don't have one, so every cause here is undercounted.",
  "Restore time is alarm to restoration. It includes travel and waiting for a crew, so it isn't how long the repair took.",
  "Services cut is TM's #MASS count, which covers mass-market services only, not business circuits.",
  "States come from TM's regions. In the Klang Valley we placed each exchange from where its faults cluster, so a few near the KL border (KIN, KE, TNP, WMU, KRT) might belong to the next state.",
  'The data stops on 11 November 2026, so that month is only partly there.',
];

/** Exchanges in the top 10%, the ones the concentration finding colours. */
export const TOP_EXCHANGES = 65;
export const CONCENTRATION_SIZES = EXCHANGE_SIZES;

/** Theft faults per hour against its busiest hour (read from the published figure). 32% start before 06:00. */
export const THEFT_HOURS = [0.33, 0.42, 0.58, 0.75, 0.87, 1, 0.95, 0.62, 0.42, 0.5, 0.56, 0.5, 0.47, 0.45, 0.5, 0.45, 0.43, 0.41, 0.38, 0.36, 0.36, 0.35, 0.35, 0.33] as const;

export interface ChangeInterval {
  label: string;
  /** Change in percent, with the ends of its 95% interval. */
  value: number;
  from: number;
  to: number;
}

export const WEATHER_CHANGES: readonly ChangeInterval[] = [
  { label: 'Rain 1–10 mm', value: 0, from: -6, to: 6 },
  { label: 'Rain 10–30 mm', value: -2, from: -9, to: 5 },
  { label: 'Rain 30 mm+', value: 2, from: -9, to: 14 },
  { label: 'Gusts 37–48 km/h', value: -7, from: -15, to: 2 },
  { label: 'Gusts 48+ km/h', value: -7, from: -29, to: 22 },
];

export const HOLIDAY_CHANGES: readonly ChangeInterval[] = [
  { label: 'Construction, holiday', value: -43, from: -55, to: -29 },
  { label: 'Construction, festive', value: -58, from: -76, to: -26 },
  { label: 'Unknown, holiday', value: -28, from: -35, to: -21 },
  { label: 'Animal, holiday', value: -10, from: -19, to: 1 },
  { label: 'Theft, holiday', value: -8, from: -21, to: 7 },
];

/** "−43%" with a real minus sign, "+2%", "0%" */
export const changeLabel = (value: number) => (value === 0 ? '0%' : `${value > 0 ? '+' : '−'}${Math.abs(value)}%`);
