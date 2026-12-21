/**
 * Routes of the field app and the header of each screen: its title, and where back goes on a sub
 * screen. Pure, so tests can reach it.
 */
import type { RequestStage } from '../preventive/types.ts';
import type { Task } from './types.ts';

export const FIELD_PATHS = {
  home: '/field',
  tasks: '/field/tasks',
  create: '/field/create',
  requests: '/field/requests',
  newRequest: '/field/requests/new',
  request: (id: string) => `/field/requests/${encodeURIComponent(id)}`,
  schedule: '/field/schedule',
  record: (id: string) => `/field/schedule/${encodeURIComponent(id)}/record`,
  inspect: (taskId: string) => `/field/inspect/${encodeURIComponent(taskId)}`,
  span: (cableId: string) => `/field/spans/${encodeURIComponent(cableId)}`,
  profile: '/field/profile',
} as const;

export type FieldTab = 'home' | 'tasks' | 'create' | 'requests' | 'schedule';

export const FIELD_TABS: ReadonlyArray<{ id: FieldTab; label: string; to: string }> = [
  { id: 'home', label: 'Home', to: FIELD_PATHS.home },
  { id: 'tasks', label: 'Tasks', to: FIELD_PATHS.tasks },
  { id: 'create', label: 'Create', to: FIELD_PATHS.create },
  { id: 'requests', label: 'Requests', to: FIELD_PATHS.requests },
  { id: 'schedule', label: 'Schedule', to: FIELD_PATHS.schedule },
];

export interface FieldScreen {
  title: string;
  tab: FieldTab | null;
  /** Where the back button goes; null on the tab screens. */
  back: string | null;
}

/** The header of a field screen from its path. */
export function fieldScreen(pathname: string): FieldScreen {
  const parts = pathname.replace(/\/+$/, '').split('/').slice(2).map(decodeURIComponent);
  const [first, second, third] = parts;
  if (!first) return { title: 'Field Team', tab: 'home', back: null };
  if (first === 'tasks') return { title: 'Tasks', tab: 'tasks', back: null };
  if (first === 'create') return { title: 'Create event', tab: 'create', back: null };
  if (first === 'requests') {
    if (!second) return { title: 'Requests', tab: 'requests', back: null };
    if (second === 'new') return { title: 'Request roller', tab: 'requests', back: FIELD_PATHS.requests };
    return { title: second, tab: 'requests', back: FIELD_PATHS.requests };
  }
  if (first === 'schedule') {
    if (second && third === 'record') return { title: 'Record installation', tab: 'schedule', back: FIELD_PATHS.schedule };
    return { title: 'Schedule', tab: 'schedule', back: null };
  }
  if (first === 'inspect') return { title: 'Inspection', tab: 'tasks', back: FIELD_PATHS.tasks };
  if (first === 'profile') return { title: 'Profile', tab: null, back: FIELD_PATHS.home };
  if (first === 'spans') return { title: 'Cable span', tab: null, back: FIELD_PATHS.tasks };
  return { title: 'Field Team', tab: null, back: FIELD_PATHS.home };
}

/** How far a request got: 1 sent, 3 approved with a date, 4 installed. */
export const trackerStep = (stage: RequestStage | null) => (stage === 'Completed' ? 4 : stage === 'Approved' ? 3 : stage === 'Requested' ? 1 : 0);

/** Where a task opens: the record form, the inspection, or the span. */
export function taskLink(task: Task): string | null {
  if (task.type === 'installation') return task.status === 'done' ? FIELD_PATHS.request(task.sourceId) : FIELD_PATHS.record(task.sourceId);
  if (task.type === 'inspection') return task.status === 'done' ? null : FIELD_PATHS.inspect(task.id);
  return task.spanId ? FIELD_PATHS.span(task.spanId) : null;
}
