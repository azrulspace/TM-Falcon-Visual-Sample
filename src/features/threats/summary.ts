/**
 * The facts of the Animal and rodent Summary: which events and installations wait, whether the cameras
 * watch, and what the patterns show. Every figure is worked out from the data files and stores, and every fact says
 * where it leads. Pure. Events and fault tickets stay apart.
 */
import type { FalconEvent } from '../../data/events.ts';
import { ackStateOf, effectiveRiskKey } from '../../data/eventSelectors.ts';
import type { UserRole } from '../../lib/permissions.ts';
import { PREDICTIVE_SITE } from '../predictive/data.ts';
import { aboutTickets, monthLabel, percent, predictionOf, siteForecast } from '../predictive/model.ts';
import { dueState, scheduledRequests } from '../preventive/rules.ts';
import type { InstallationRequest } from '../preventive/types.ts';
import { DEFAULT_SITE_ID } from '../sites/config.ts';
import { BLOCK_HOURS } from './history/explore/query.ts';
import { TICKET_STATES, ticketExchanges } from './history/places.ts';
import { animalTickets } from './history/tickets.ts';
import { TICKET_CABINETS } from './hotspots/faultTickets.ts';
import { hotspotPath } from './hotspots/zones.ts';
import { canThreat, eventListPath, threatPagePath } from './rules.ts';

/** What the patterns card covers. */
export type SummaryScope = 'national' | 'site';

/** The scope in the address, so Back returns to the same view. The site of the header by default. */
export const parseSummaryScope = (params: URLSearchParams): SummaryScope => (params.get('scope') === 'national' ? 'national' : 'site');

export interface BusiestTime {
  start: number;
  /** The hour it ends, up to 24. */
  end: number;
  tickets: number;
}

/** A part is null when the role may not view it. */
export interface SummaryFacts {
  /** From TM fault tickets, all over the same period. Every figure of a scope covers that place only. */
  patterns: {
    national: { tickets: number; busiest: BusiestTime & { to: string }; state: { name: string; tickets: number; to: string }; exchange: { code: string; name: string; tickets: number; to: string } };
    /** Null for a site without fault tickets. */
    site: {
      tickets: number;
      busiest: BusiestTime & { to: string };
      cabinet: { id: string; tickets: number; noCabinet: number; to: string };
      /** `tickets` and `period` say what the prediction is made from: less than the whole period. */
      forecast: { about: string; chance: string; tickets: number; period: string; to: string } | null;
    } | null;
  } | null;
  events: { highPending: number; pending: number; total: number; toHigh: string; toPending: string } | null;
  cameras: { online: number; total: number; to: string } | null;
  protection: {
    /** Approved installations past their date: how many days each is late, the most late first. */
    late: { count: number; days: number[]; teams: string[] };
    scheduled: number;
    toApproved: string;
  } | null;
}

/** The 3-hour block with the most tickets, joined with the blocks right after it that have just as many. */
export function busiestTime(tickets: ReadonlyArray<{ hour: number }>): BusiestTime {
  const blocks = Array.from({ length: 24 / BLOCK_HOURS }, () => 0);
  for (const { hour } of tickets) blocks[Math.floor(hour / BLOCK_HOURS)] += 1;
  const most = Math.max(...blocks);
  const first = blocks.indexOf(most);
  let last = first;
  while (blocks[last + 1] === most) last += 1;
  return { start: first * BLOCK_HOURS, end: (last + 1) * BLOCK_HOURS, tickets: most * (last - first + 1) };
}

/** The blocks of a busiest time as the Time of day filter of History. */
const blocksOf = ({ start, end }: BusiestTime) => Array.from({ length: (end - start) / BLOCK_HOURS }, (_, i) => start + i * BLOCK_HOURS).join('|');

const mostTickets = <T extends { tickets: number }>(places: readonly T[]) => places.reduce((best, place) => (place.tickets > best.tickets ? place : best));

function patternFacts(siteId: string | undefined): NonNullable<SummaryFacts['patterns']> {
  const history = (params: Record<string, string>) => `${threatPagePath('animal', 'history')}?${new URLSearchParams(params)}`;
  const all = animalTickets();
  const own = all.filter((ticket) => ticket.exchange === PREDICTIVE_SITE.code);
  const [busiest, siteBusiest] = [busiestTime(all), busiestTime(own)];
  const state = mostTickets(TICKET_STATES);
  const exchange = mostTickets(ticketExchanges());
  const [cabinet] = TICKET_CABINETS.rows;
  const prediction = predictionOf('animal');
  const forecast = prediction && siteForecast(prediction, 'month', null);
  return {
    national: {
      tickets: all.length,
      busiest: { ...busiest, to: history({ 'f.block': blocksOf(busiest) }) },
      state: { name: state.name, tickets: state.tickets, to: history({ state: state.id }) },
      exchange: { code: exchange.code, name: exchange.area, tickets: exchange.tickets, to: history({ exchange: exchange.code }) },
    },
    // ponytail: only this site has its tickets by cabinet and a forecast. Look the exchange up by site when TM names more.
    site: siteId !== DEFAULT_SITE_ID ? null : {
      tickets: own.length,
      busiest: { ...siteBusiest, to: history({ exchange: PREDICTIVE_SITE.code, 'f.block': blocksOf(siteBusiest) }) },
      cabinet: { id: cabinet.id, tickets: cabinet.tickets, noCabinet: TICKET_CABINETS.unassigned.tickets, to: hotspotPath('ticketCabinets', cabinet.id) },
      forecast: forecast && {
        about: aboutTickets(forecast.mean),
        chance: percent(forecast.chance),
        tickets: forecast.basedOn.tickets,
        period: `${monthLabel(forecast.basedOn.first)} to ${monthLabel(forecast.basedOn.last)}`,
        to: threatPagePath('animal', 'predictive'),
      },
    },
  };
}

/** `events`, `requests` and `devices` are those of Animal and rodent; `today` is a calendar date in MYT; `siteId` is the site of the header. */
export function summaryFacts({ role, events, requests, devices, today, siteId }: { role: UserRole; events: readonly FalconEvent[]; requests: readonly InstallationRequest[]; devices: ReadonlyArray<{ type: string; connectivityState: string }>; today: string; siteId: string | undefined }): SummaryFacts {
  const pending = events.filter((event) => ackStateOf(event) === 'pending');
  const list = eventListPath('animal');
  const cameras = devices.filter((device) => device.type === 'Camera');
  const scheduled = scheduledRequests([...requests]);
  const late = scheduled.filter((item) => dueState(item.plannedFor!, today).state === 'overdue');
  const seesEvents = canThreat(role, 'animal', 'events.view');
  return {
    patterns: canThreat(role, 'animal', 'analytics.view') ? patternFacts(siteId) : null,
    events: seesEvents ? { highPending: pending.filter((event) => effectiveRiskKey(event) === 'high').length, pending: pending.length, total: events.length, toHigh: `${list}?risk=high&ack=pending`, toPending: `${list}?ack=pending` } : null,
    cameras: seesEvents ? { online: cameras.filter((camera) => camera.connectivityState === 'online').length, total: cameras.length, to: threatPagePath('animal', 'live') } : null,
    protection: canThreat(role, 'animal', 'preventive.view')
      ? {
          late: { count: late.length, days: late.map((item) => dueState(item.plannedFor!, today).days), teams: [...new Set(late.flatMap((item) => item.assignedTeam ?? []))] },
          scheduled: scheduled.length,
          toApproved: `${threatPagePath('animal', 'requests')}?stage=Approved`,
        }
      : null,
  };
}
