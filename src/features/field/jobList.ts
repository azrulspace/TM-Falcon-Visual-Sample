/**
 * The job list of a team: open jobs grouped by place, so the team decides where to go and sees everything
 * to do there. Sorted by the nearest place or by the most late job. Pure.
 */
import { haversineDistanceMeters } from '../../lib/geo.ts';
import { placeParts, type Point } from './place.ts';
import type { AiInsight, Task } from './types.ts';

export type JobFilter = 'all' | 'installation' | 'inspection' | 'done';
export type JobSort = 'near' | 'late';

export interface JobPlace {
  /** The street and its cabinet: two jobs with the same one are at one place. */
  id: string;
  title: string;
  near: string | null;
  place: Point | null;
  /** From the person to the place, or null when the position is not known. */
  metres: number | null;
  jobs: Task[];
  /** The risk street that passes here. */
  risk: AiInsight | null;
}

/** Open and finished jobs. A job that waits to be sent is finished for the team, so nobody records it twice. */
export function jobLists(tasks: readonly Task[], waiting: ReadonlySet<string>) {
  const finished = (task: Task) => task.status === 'done' || waiting.has(task.id);
  return { open: tasks.filter((task) => !finished(task)), done: tasks.filter(finished) };
}

const FAR = Number.POSITIVE_INFINITY;

export interface GroupOptions {
  from: Point | null;
  sort: JobSort;
  risks?: readonly AiInsight[];
  /** Jobs the team could not do. They wait for the Operator, so they come last. */
  blocked?: ReadonlySet<string>;
}

/** The places of the jobs in working order. Without a position the most late job comes first. */
export function groupJobs(tasks: readonly Task[], { from, sort, risks = [], blocked = new Set() }: GroupOptions): JobPlace[] {
  const groups = new Map<string, JobPlace>();
  for (const task of [...tasks].sort((a, b) => Number(blocked.has(a.id)) - Number(blocked.has(b.id)) || a.dueDate.localeCompare(b.dueDate) || a.id.localeCompare(b.id))) {
    const { title, near } = placeParts(task.place);
    // A place with no name of its own is only itself.
    const id = near || title.startsWith('Cabinet') ? `${title}|${near ?? ''}` : task.place ? `${task.place.lat},${task.place.lng}` : task.id;
    const metres = from && task.place ? haversineDistanceMeters(from, task.place) : null;
    const group = groups.get(id);
    if (group) {
      group.jobs.push(task);
      if (metres !== null && metres < (group.metres ?? FAR)) Object.assign(group, { metres, place: task.place });
      continue;
    }
    const cabinet = `${title} ${near ?? ''}`.match(/C\d+\w*/)?.[0];
    groups.set(id, { id, title, near, place: task.place, metres, jobs: [task], risk: risks.find((item) => item.street === title || (cabinet && item.cabinets.includes(cabinet))) ?? null });
  }
  const waits = (group: JobPlace) => Number(group.jobs.every((job) => blocked.has(job.id)));
  const nearest = sort === 'near' && from;
  return [...groups.values()].sort(
    (a, b) => waits(a) - waits(b) || (nearest ? (a.metres ?? FAR) - (b.metres ?? FAR) : 0) || a.jobs[0].dueDate.localeCompare(b.jobs[0].dueDate) || a.id.localeCompare(b.id),
  );
}

/** "350 m away", "1.2 km away". */
export function awayText(metres: number): string {
  if (metres < 30) return 'You are here';
  if (metres < 1000) return `${Math.round(metres / 10) * 10} m away`;
  return `${metres < 10_000 ? (metres / 1000).toFixed(1) : Math.round(metres / 1000)} km away`;
}

/** The name of a check and what good looks like: "Cable: no bites" reads as "Cable" and "No bites". */
export function checkParts(label: string): { name: string; good: string | null } {
  const at = label.indexOf(':');
  const good = at > 0 ? label.slice(at + 1).trim() : '';
  return good ? { name: label.slice(0, at).trim(), good: good[0].toUpperCase() + good.slice(1) } : { name: label, good: null };
}
