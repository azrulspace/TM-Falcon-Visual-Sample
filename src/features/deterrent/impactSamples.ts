/**
 * Sample observations for the Effectiveness pages. Staging has no observation records yet, so these show
 * how a result reads. They never enter the stored records, every screen marks them as sample data, and a
 * roller stops using them once a person records an observation of its own.
 */
import { seededId } from '../assets/mockData.ts';
import { statusOfCounts } from './impact.ts';
import type { CrossingObservation } from './types.ts';

function observation(id: number, roller: number, at: string, minutes: number, turnedBack: number, animals: number, note: string): CrossingObservation {
  return {
    id: `SAMPLE-${id}`,
    rollerKey: seededId('protection', roller),
    phase: 'after',
    minutes,
    turnedBack,
    animals,
    damage: 0,
    status: statusOfCounts({ turnedBack, animals, damage: 0 }),
    observedAt: `2026-${at}:00+08:00`,
    sourceEventId: '',
    note,
    imageName: null,
    videoName: null,
    by: 'Field Team (sample)',
    at: `2026-${at}:00+08:00`,
  };
}

export const SAMPLE_OBSERVATIONS: readonly CrossingObservation[] = [
  observation(1, 4, '12-07T08:30', 60, 4, 3, 'Four turned back at the first roller. Three jumped over it.'),
  observation(2, 4, '12-16T08:15', 60, 6, 1, 'One crossed on the messenger wire, not on the cable.'),
  observation(3, 4, '12-22T08:20', 60, 5, 0, 'The whole group turned back.'),
  observation(4, 5, '12-15T09:00', 60, 3, 3, 'Rollers turn freely. No new marks.'),
  observation(5, 6, '12-20T10:00', 60, 1, 4, 'They jump over the short row of rollers.'),
];
