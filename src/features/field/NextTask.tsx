import { awayText, metresTo, nearestFirst } from './nearby';
import { RowList, TaskRow } from './parts';
import type { Point } from './place';
import { useTaskLists } from './useTaskLists';

/** After a task is finished: the nearest open task from there, so nobody has to go back and search. */
export function NextTask({ from, doneId }: { from: Point | null; doneId: string }) {
  const { open, today } = useTaskLists();
  const next = nearestFirst(open.filter((task) => task.id !== doneId), from)[0];
  if (!next) return null;
  const metres = metresTo(from, next);
  return (
    <section aria-label="Next task" className="space-y-2">
      <h2 className="text-sm font-semibold text-foreground">Next task near here</h2>
      <RowList label="Next task near here">
        <TaskRow task={next} today={today} away={metres === null ? null : metres < 30 ? 'Same place' : awayText(metres)} />
      </RowList>
    </section>
  );
}
