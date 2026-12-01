/** Seed acknowledgements on existing acknowledged events, so TFV 342 AC 4, AC 5 and AC 9 can be tried at once. */
import { EVENT_RISK_SCHEMA_VERSION } from './config.ts';
import type { EventRiskDocument } from './types.ts';

export const SEED_RISK_EVENTS = {
  /** High event changed to Low with a reason (AC 4, AC 5). */
  changed: 'EVT-0215',
  /** Acknowledged at its AI level (AC 9). */
  kept: 'EVT-0214',
} as const;

export function buildRiskSeed(now: Date = new Date()): EventRiskDocument {
  const at = (hoursAgo: number) => new Date(now.getTime() - hoursAgo * 3_600_000).toISOString();
  return {
    schemaVersion: EVENT_RISK_SCHEMA_VERSION,
    revision: 1,
    acknowledgements: [
      { eventId: SEED_RISK_EVENTS.changed, aiLevel: 'High', level: 'Low', reason: 'The monkeys moved away from the cable and no damage was found.', by: 'Daniel Tan', at: at(20) },
      { eventId: SEED_RISK_EVENTS.kept, aiLevel: 'High', level: 'High', by: 'Aisha Rahman', at: at(30) },
    ],
  };
}
