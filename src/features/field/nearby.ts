/** How far the tasks of a team are, so the person can start with the nearest one. Pure. */
import { haversineDistanceMeters } from '../../lib/geo.ts';
import type { Point } from './place.ts';
import type { Task } from './types.ts';

/** From a person to a task in metres, or null when one of the two places is not known. */
export const metresTo = (from: Point | null, task: Pick<Task, 'place'>) => (from && task.place ? haversineDistanceMeters(from, task.place) : null);

const FAR = Number.POSITIVE_INFINITY;

/** The nearest task first. Tasks without a place keep their order at the end. */
export const nearestFirst = (tasks: readonly Task[], from: Point | null): Task[] => (from ? [...tasks].sort((a, b) => ((metresTo(from, a) ?? FAR) - (metresTo(from, b) ?? FAR)) || 0) : [...tasks]);

/** "350 m away", "1.2 km away". */
export function awayText(metres: number): string {
  if (metres < 30) return 'You are here';
  if (metres < 1000) return `${Math.round(metres / 10) * 10} m away`;
  return `${metres < 10_000 ? (metres / 1000).toFixed(1) : Math.round(metres / 1000)} km away`;
}
