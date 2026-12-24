/**
 * The facts of the Animal and rodent Summary: what the patterns show, which events wait and how the
 * protection work stands. Every figure is worked out from the data files and stores, and every fact says
 * where it leads. Pure. Events and fault tickets stay apart, and sample checks are never counted.
 */
import type { FalconEvent } from '../../data/events.ts';
import { ackStateOf, effectiveRiskKey, sourceCounts } from '../../data/eventSelectors.ts';
import type { UserRole } from '../../lib/permissions.ts';
import { impactSummary, type ImpactRow } from '../deterrent/impact.ts';
import { aboutTickets, percent, predictionOf, siteForecast } from '../predictive/model.ts';
import { dueState, scheduledRequests } from '../preventive/rules.ts';
import type { InstallationRequest } from '../preventive/types.ts';
import { BLOCK_HOURS, blockOf } from './history/explore/query.ts';
import { HOUR_COUNTS } from './history/tickets.ts';
import { FAULT_TICKETS, TICKET_CABINETS } from './hotspots/faultTickets.ts';
import { hotspotPath } from './hotspots/zones.ts';
import { canThreat, eventListPath, threatPagePath } from './rules.ts';

/** A block is null when the role may not view it. */
export interface SummaryFacts {
  /** From TM fault tickets. The block covers Malaysia; the cabinet and the forecast cover the site. */
  patterns: {
    block: { start: number; tickets: number; total: number; to: string };
    cabinet: { id: string; tickets: number; noCabinet: number; total: number; to: string };
    forecast: { about: string; chance: string; to: string } | null;
  } | null;
  events: { highPending: number; pending: number; camera: number; people: number; toHigh: string; toPending: string } | null;
  protection: {
    /** Approved installations past their date: how many days each is late, the most late first. */
    late: { count: number; days: number[]; teams: string[] };
    scheduled: number;
    completed: number;
    /** Rollers with a recorded comparison. Samples never count. */
    checks: { compared: number; working: number };
    toApproved: string;
    toEffectiveness: string;
  } | null;
}

const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);

function patternFacts(): NonNullable<SummaryFacts['patterns']> {
  const blocks = HOUR_COUNTS.flatMap((_, hour) => (blockOf(hour) === hour ? [{ start: hour, tickets: sum(HOUR_COUNTS.slice(hour, hour + BLOCK_HOURS)) }] : []));
  const busiest = blocks.reduce((best, block) => (block.tickets > best.tickets ? block : best));
  const [cabinet] = TICKET_CABINETS.rows;
  const prediction = predictionOf('animal');
  const forecast = prediction && siteForecast(prediction, 'month', null);
  return {
    block: { ...busiest, total: sum(HOUR_COUNTS), to: `${threatPagePath('animal', 'history')}?sh=${busiest.start}` },
    cabinet: { id: cabinet.id, tickets: cabinet.tickets, noCabinet: TICKET_CABINETS.unassigned.tickets, total: FAULT_TICKETS, to: hotspotPath('ticketCabinets', cabinet.id) },
    forecast: forecast && { about: aboutTickets(forecast.mean), chance: percent(forecast.chance), to: threatPagePath('animal', 'predictive') },
  };
}

/** `events` and `requests` are those of Animal and rodent; `today` is a calendar date in MYT. */
export function summaryFacts({ role, events, requests, impact, today }: { role: UserRole; events: readonly FalconEvent[]; requests: readonly InstallationRequest[]; impact: readonly ImpactRow[]; today: string }): SummaryFacts {
  const pending = events.filter((event) => ackStateOf(event) === 'pending');
  const sources = sourceCounts(events);
  const list = eventListPath('animal');
  const scheduled = scheduledRequests([...requests]);
  const late = scheduled.filter((item) => dueState(item.plannedFor!, today).state === 'overdue');
  const { compared, working } = impactSummary(impact.filter((row) => !row.sample));
  return {
    patterns: canThreat(role, 'animal', 'analytics.view') ? patternFacts() : null,
    events: canThreat(role, 'animal', 'events.view')
      ? { highPending: pending.filter((event) => effectiveRiskKey(event) === 'high').length, pending: pending.length, camera: sources.camera, people: sources.manual, toHigh: `${list}?risk=high&ack=pending`, toPending: `${list}?ack=pending` }
      : null,
    protection: canThreat(role, 'animal', 'preventive.view')
      ? {
          late: { count: late.length, days: late.map((item) => dueState(item.plannedFor!, today).days), teams: [...new Set(late.flatMap((item) => item.assignedTeam ?? []))] },
          scheduled: scheduled.length,
          completed: requests.filter((item) => item.stage === 'Completed').length,
          checks: { compared, working },
          toApproved: `${threatPagePath('animal', 'requests')}?stage=Approved`,
          toEffectiveness: threatPagePath('animal', 'effectiveness'),
        }
      : null,
  };
}
