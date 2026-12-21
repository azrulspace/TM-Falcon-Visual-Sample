/**
 * Sample checks for the before and after view. Staging has no checks yet, so these show how a
 * comparison reads. They never enter the stored records, every screen marks them as sample data, and
 * a roller stops using them once a person records a check of its own.
 */
import { seededId } from '../assets/mockData.ts';
import type { CrossingObservation } from './types.ts';

function check(id: number, roller: number, phase: 'before' | 'after', at: string, minutes: number, animals: number, damage: number, note: string): CrossingObservation {
  return {
    id: `SAMPLE-${id}`,
    rollerKey: seededId('protection', roller),
    phase,
    minutes,
    animals,
    damage,
    status: phase === 'before' ? 'under_observation' : 'successful',
    observedAt: `2026-${at}:00+08:00`,
    sourceEventId: '',
    note,
    imageName: null,
    videoName: null,
    by: 'Field Team (sample)',
    at: `2026-${at}:00+08:00`,
  };
}

export const SAMPLE_CHECKS: readonly CrossingObservation[] = [
  check(1, 4, 'before', '11-30T08:30', 60, 8, 1, 'Monkeys use this span to reach the trees behind the houses.'),
  check(2, 4, 'after', '12-07T08:30', 60, 3, 0, 'Two turned back at the first roller.'),
  check(3, 4, 'after', '12-16T08:15', 60, 1, 0, 'One crossed on the messenger wire, not on the cable.'),
  check(4, 5, 'before', '12-08T09:00', 30, 5, 2, 'Bite marks near the joint.'),
  check(5, 5, 'after', '12-15T09:00', 60, 3, 0, 'Rollers turn freely. No new marks.'),
  check(6, 6, 'before', '12-14T10:00', 60, 6, 0, 'Small group in the morning.'),
  check(7, 6, 'after', '12-20T10:00', 60, 4, 0, 'They jump over the short row of rollers.'),
  check(8, 7, 'before', '12-15T08:45', 30, 4, 1, 'Counted before the rollers went on.'),
];
