import { ClipboardList } from 'lucide-react';
import { DuePill, EmptyNote, ListRow, RowList, TASK_ACTION } from '../parts';
import { taskForm } from '../paths';
import { placeName } from '../place';
import { useTaskLists } from '../useTaskLists';

/** Record finished work without searching for the task: the open work of the team, each row opens its form. */
export default function FieldFinishedWork() {
  const { open: tasks, today } = useTaskLists();
  const open = tasks.flatMap((task) => {
    const form = taskForm(task);
    return form ? [{ task, form }] : [];
  });
  return (
    <div className="space-y-3 animate-in fade-in duration-200">
      <p className="text-sm text-muted-foreground">Which work did you finish?</p>
      {open.length ? (
        <RowList label="Open work">
          {open.map(({ task, form }) => (
            <ListRow key={task.id} to={form} title={TASK_ACTION[task.type]} detail={<>{placeName(task.place) ?? 'Place not known'} · <span className="font-mono">{task.code}</span></>} trailing={<DuePill task={task} today={today} />} />
          ))}
        </RowList>
      ) : (
        <EmptyNote icon={<ClipboardList className="size-5 text-muted-foreground" strokeWidth={1.5} />} title="No open work">
          Your team has no installation or inspection to record. New work shows under Tasks.
        </EmptyNote>
      )}
    </div>
  );
}
