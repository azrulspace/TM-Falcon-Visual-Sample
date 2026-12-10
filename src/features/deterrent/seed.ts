/** Seed roller records, relative to the load time, for the register rollers and one recorded request. */
import { seededId } from '../assets/mockData.ts';
import { DETERRENT_CFG } from './config.ts';
import type { CrossingObservation, CrossingResult, DeterrentDocument } from './types.ts';

const FIELD = 'Field (sample)';
const OPERATOR = 'Operator (sample)';

export function buildDeterrentSeed(now: Date): DeterrentDocument {
  const at = (daysAgo: number) => new Date(now.getTime() - daysAgo * 86_400_000).toISOString();
  const day = (daysAgo: number) => new Date(now.getTime() + 8 * 3_600_000 - daysAgo * 86_400_000).toISOString().slice(0, 10);
  const first = seededId('protection', 2);
  const second = seededId('protection', 3);
  const recorded = 'REQ-0004';
  const seen = (id: number, rollerKey: string, result: CrossingResult, daysAgo: number, animals: number, note = ''): CrossingObservation => ({
    id: `OBS-${String(id).padStart(4, '0')}`,
    rollerKey,
    result,
    observedAt: day(daysAgo),
    animals,
    sourceEventId: null,
    note,
    by: FIELD,
    at: at(daysAgo),
  });
  return {
    schemaVersion: DETERRENT_CFG.schemaVersion,
    revision: 1,
    inspections: [
      { id: 'INS-0002', rollerKey: recorded, condition: 'Needs maintenance', inspectedAt: day(1), note: 'Two rollers move on the cable.', by: FIELD, at: at(1) },
      { id: 'INS-0001', rollerKey: first, condition: 'Good', inspectedAt: day(9), note: 'Rollers turn freely, no damage.', by: OPERATOR, at: at(9) },
    ],
    observations: [
      seen(7, recorded, 'successful', 1, 1, 'One monkey passed over the loose roller.'),
      seen(6, recorded, 'unsuccessful', 2, 3),
      seen(5, recorded, 'unsuccessful', 4, 2),
      seen(4, recorded, 'unsuccessful', 6, 4, 'The group turned back to the tree.'),
      seen(3, first, 'unsuccessful', 3, 1),
      seen(2, first, 'unsuccessful', 8, 2),
      seen(1, second, 'successful', 5, 1),
    ],
  };
}
