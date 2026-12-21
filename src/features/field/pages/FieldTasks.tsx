import { useMemo, useState } from 'react';
import { ClipboardList } from 'lucide-react';
import { SegmentedRadio } from '@/components/common/SegmentedRadio';
import { useAssetsSnapshot } from '@/features/assets/hooks';
import { useSession, useTasks } from '../hooks';
import { TaskRow } from '../parts';
import type { TaskStatus } from '../types';

type Filter = 'all' | TaskStatus;

const FILTERS: ReadonlyArray<{ value: Filter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'todo', label: 'Upcoming' },
  { value: 'done', label: 'Done' },
];

/** Every task of the team: installations, inspections and Field reports to verify. */
export default function FieldTasks() {
  const { team } = useSession();
  const tasks = useTasks(team);
  const { cables } = useAssetsSnapshot();
  const [filter, setFilter] = useState<Filter>('all');
  const shown = useMemo(() => (filter === 'all' ? tasks : tasks.filter((task) => task.status === filter)), [tasks, filter]);
  const spanLabel = (id: string | null) => (id ? (cables.find((cable) => cable.id === id)?.spanLabel ?? null) : null);

  return (
    <div className="space-y-3 animate-in fade-in duration-200">
      <div className="sr-only" role="status" aria-live="polite">{`${shown.length} ${shown.length === 1 ? 'task' : 'tasks'}.`}</div>
      <p className="text-xs text-muted-foreground">{team ? `Tasks of ${team} and tasks not assigned to a team yet.` : 'Tasks of all teams.'}</p>
      <SegmentedRadio label="Task status" options={FILTERS} value={filter} onChange={setFilter} className="h-11 w-full overflow-x-auto" />
      {shown.length ? (
        <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card shadow-xs">
          {shown.map((task) => (
            <TaskRow key={task.id} task={task} spanLabel={spanLabel(task.spanId)} />
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border px-4 py-10 text-center">
          <ClipboardList className="size-5 text-muted-foreground" />
          <p className="text-sm font-semibold text-foreground">No tasks</p>
          <p className="text-xs text-muted-foreground">Tasks appear when a request is approved, an inspection is confirmed or a Field report is created.</p>
        </div>
      )}
    </div>
  );
}
