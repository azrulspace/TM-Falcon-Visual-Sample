/**
 * Seed acknowledgements, taken from the event seed (E1): every acknowledged event keeps its AI level,
 * and the demo profile adds "Low (AI: High)" and "Medium (AI: not rated)" (TFV 342 AC 4, AC 8).
 */
import { EVENT_SEED_ACKNOWLEDGEMENTS } from '../../data/events.ts';
import { DEMO_SEQS, codeOf } from '../../data/eventSeed.ts';
import { EVENT_RISK_SCHEMA_VERSION } from './config.ts';
import type { EventRiskDocument } from './types.ts';

export const SEED_RISK_EVENTS = {
  /** High event changed to Low with a reason (demo profile). */
  changed: codeOf(DEMO_SEQS.ackedLow),
  /** Event with no AI level acknowledged as Medium (demo profile). */
  noAi: codeOf(DEMO_SEQS.ackedNoAi),
  /** Acknowledged at its AI level. */
  kept: EVENT_SEED_ACKNOWLEDGEMENTS[0]?.eventId ?? codeOf(547),
} as const;

export function buildRiskSeed(_now: Date = new Date()): EventRiskDocument {
  return {
    schemaVersion: EVENT_RISK_SCHEMA_VERSION,
    revision: 1,
    acknowledgements: EVENT_SEED_ACKNOWLEDGEMENTS.map((ack) => ({ ...ack })),
  };
}
