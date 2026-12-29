import { useMemo } from 'react';
import { todayMyt } from '@/features/preventive/rules';
import { getServerNow } from '@/lib/dateTime';
import { type BlockedInput, openBlocked } from './blocked';
import { useFieldActions } from './actions';
import { useBlockedJobs, useSession, useTasks } from './hooks';
import type { TaskState } from './parts';
import { taskLists, waitingTaskIds } from './rules';

/**
 * The tasks of the team as today, upcoming and done, the same on Home, Tasks, the map and the forms. It
 * joins the records with what waits in the offline queue and what the team could not do.
 */
export function useTaskLists() {
  const { team } = useSession();
  const tasks = useTasks(team);
  const { pending } = useFieldActions();
  const records = useBlockedJobs();
  const today = todayMyt(getServerNow());
  return useMemo(() => {
    const waiting = waitingTaskIds(pending);
    const blocked = new Set([...openBlocked(records).keys(), ...pending.filter((item) => item.kind === 'blocked').map((item) => (item.payload as { input: BlockedInput }).input.taskId)]);
    const lists = taskLists(tasks, today, waiting, blocked);
    return {
      tasks,
      lists,
      today,
      /** What a team can do now: not finished, and not waiting for an answer. */
      open: [...lists.today, ...lists.upcoming].filter((task) => !blocked.has(task.id)),
      stateOf: (taskId: string): TaskState => (waiting.has(taskId) ? 'waiting' : blocked.has(taskId) ? 'blocked' : null),
    };
  }, [tasks, pending, records, today]);
}
