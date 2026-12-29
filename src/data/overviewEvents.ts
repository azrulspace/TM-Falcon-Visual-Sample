/**
 * The events of the Overview: which ones a time window holds and in which order. Pure, reached by tests.
 */
import type { ThreatId } from '../features/threats/types.ts';
import { isInRange, mytDay, type DateRange } from '../lib/calendar.ts';
import { getCapturedInstant } from '../lib/dateTime.ts';
import { effectiveRiskKey } from './eventSelectors.ts';
import type { FalconEvent } from './events.ts';

/** What the Overview shows: the events waiting now, or those of the picked History dates. */
export interface OverviewWindow {
  mode: 'Active now' | 'History';
  range: DateRange | null;
}

const LEVELS = ['high', 'medium', 'low', 'none'];
const levelRank = (event: FalconEvent) => LEVELS.indexOf(effectiveRiskKey(event));
const capturedTime = (event: FalconEvent) => getCapturedInstant(event.captured)?.date.getTime() ?? 0;

/** The highest priority first, then the newest. An event without a level comes last. */
export function urgentFirst(events: readonly FalconEvent[]): FalconEvent[] {
  return events
    .map((event) => ({ event, rank: levelRank(event), time: capturedTime(event) }))
    .sort((a, b) => a.rank - b.rank || b.time - a.time)
    .map(({ event }) => event);
}

/** The newest first. */
export function newestFirst(events: readonly FalconEvent[]): FalconEvent[] {
  return events
    .map((event) => ({ event, time: capturedTime(event) }))
    .sort((a, b) => b.time - a.time)
    .map(({ event }) => event);
}

/** The events the role may see, newest first: those that wait now, or all of the picked dates. History without dates is empty. */
export function eventsInWindow(events: readonly FalconEvent[], { mode, range }: OverviewWindow, threats: readonly ThreatId[]): FalconEvent[] {
  if (mode === 'History' && !range) return [];
  return newestFirst(
    events.filter((event) => {
      if (!event.threatId || !threats.includes(event.threatId)) return false;
      if (mode === 'Active now') return event.state === 'New';
      const captured = getCapturedInstant(event.captured)?.date;
      return captured !== undefined && isInRange(mytDay(captured), range);
    }),
  );
}
