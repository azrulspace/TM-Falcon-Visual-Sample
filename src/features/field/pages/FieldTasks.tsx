import { useMemo, useState } from 'react';
import { ClipboardList } from 'lucide-react';
import { SegmentedRadio } from '@/components/common/SegmentedRadio';
import { useAssetsSnapshot } from '@/features/assets/hooks';
import { useSession, useTasks } from '../hooks';
import { TaskRow } from '../parts';
import type { TaskStatus } from '../types';

type Filter = 'all' | TaskStatus;

const FILTERS: ReadonlyArray<{ value: Filter; label: string }> = [
  { value: 'all', label: 'Semua' },
  { value: 'in_progress', label: 'Berjalan' },
  { value: 'todo', label: 'Akan datang' },
  { value: 'done', label: 'Selesai' },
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
      <div className="sr-only" role="status" aria-live="polite">{`${shown.length} tugas.`}</div>
      <p className="text-xs text-muted-foreground">{team ? `Tugas ${team} dan tugas yang belum diberikan ke tim.` : 'Tugas semua tim.'}</p>
      <SegmentedRadio label="Status tugas" options={FILTERS} value={filter} onChange={setFilter} className="h-11 w-full overflow-x-auto" />
      {shown.length ? (
        <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card shadow-xs">
          {shown.map((task) => (
            <TaskRow key={task.id} task={task} spanLabel={spanLabel(task.spanId)} />
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border px-4 py-10 text-center">
          <ClipboardList className="size-5 text-muted-foreground" />
          <p className="text-sm font-semibold text-foreground">Tidak ada tugas</p>
          <p className="text-xs text-muted-foreground">Tugas muncul saat request disetujui, inspection dikonfirmasi, atau Field report dibuat.</p>
        </div>
      )}
    </div>
  );
}
