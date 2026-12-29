/**
 * Routes of the field app and the header of each screen: its title, where back goes on a sub screen,
 * and its layout. Pure, so tests can reach it.
 */
import type { RequestStage } from '../preventive/types.ts';
import { installationTaskId, type SentItem } from './rules.ts';
import type { Task } from './types.ts';

export type TaskFilter = 'today' | 'upcoming' | 'done';
export type ActivityFilter = 'all' | 'events' | 'rollers' | 'checks';

const enc = encodeURIComponent;
const query = (values: Record<string, string | null | undefined>) => {
  const params = new URLSearchParams(Object.entries(values).filter((entry): entry is [string, string] => Boolean(entry[1])));
  const text = params.toString();
  return text ? `?${text}` : '';
};

export const FIELD_PATHS = {
  home: '/field',
  tasks: '/field/tasks',
  tasksShown: (show: TaskFilter) => `/field/tasks${query({ show: show === 'today' ? null : show })}`,
  task: (taskId: string) => `/field/tasks/${enc(taskId)}`,
  install: (requestId: string) => `/field/tasks/${enc(installationTaskId(requestId))}/install`,
  inspect: (taskId: string) => `/field/tasks/${enc(taskId)}/inspect`,
  map: '/field/map',
  activity: '/field/activity',
  activityShown: (show: ActivityFilter) => `/field/activity${query({ show: show === 'all' ? null : show })}`,
  create: '/field/create',
  newEvent: (from: { street?: string | null } = {}) => `/field/create/event${query(from)}`,
  newRequest: (from: { event?: string | null; street?: string | null } = {}) => `/field/create/roller${query(from)}`,
  newInspection: (from: { roller?: string | null } = {}) => `/field/create/inspection${query(from)}`,
  newObservation: (from: { roller?: string | null } = {}) => `/field/create/observation${query(from)}`,
  finishedWork: '/field/create/work',
  area: (street: string) => `/field/areas/${enc(street)}`,
  event: (id: string) => `/field/events/${enc(id)}`,
  request: (id: string) => `/field/requests/${enc(id)}`,
  inspection: (id: string) => `/field/inspections/${enc(id)}`,
  span: (cableId: string) => `/field/spans/${enc(cableId)}`,
  profile: '/field/profile',
} as const;

export type FieldTab = 'home' | 'tasks' | 'create' | 'map' | 'activity';

/** The five places of the app. Create opens its menu; its route shows the same choices as a page. */
export const FIELD_TABS: ReadonlyArray<{ id: FieldTab; label: string; to: string }> = [
  { id: 'home', label: 'Home', to: FIELD_PATHS.home },
  { id: 'tasks', label: 'Tasks', to: FIELD_PATHS.tasks },
  { id: 'create', label: 'Create', to: FIELD_PATHS.create },
  { id: 'map', label: 'Map', to: FIELD_PATHS.map },
  { id: 'activity', label: 'Activity', to: FIELD_PATHS.activity },
];

export interface FieldScreen {
  title: string;
  tab: FieldTab | null;
  /** Where the back button goes when there is no earlier screen; null on the tab screens. */
  back: string | null;
  /** list: tablet width. detail: reading width. form: reading width, own action bar, no bottom bar. map: edge to edge. */
  layout: 'list' | 'detail' | 'form' | 'map';
}

const FORM_TITLE: Record<string, string> = { event: 'Report an event', roller: 'Request a roller', inspection: 'Request an inspection', observation: 'Record an observation' };

/** The header and layout of a field screen from its path. */
export function fieldScreen(pathname: string): FieldScreen {
  const [first, second, third] = pathname.replace(/\/+$/, '').split('/').slice(2).map(decodeURIComponent);
  const detail = (title: string, tab: FieldTab | null, back: string): FieldScreen => ({ title, tab, back, layout: 'detail' });
  switch (first) {
    case undefined:
      return { title: 'Home', tab: 'home', back: null, layout: 'list' };
    case 'tasks':
      if (!second) return { title: 'Tasks', tab: 'tasks', back: null, layout: 'list' };
      if (third) return { title: third === 'inspect' ? 'Inspection' : 'Record installation', tab: 'tasks', back: FIELD_PATHS.task(second), layout: 'form' };
      return { ...detail('Task', 'tasks', FIELD_PATHS.tasks), layout: 'form' };
    case 'map':
      return { title: 'Map', tab: 'map', back: null, layout: 'map' };
    case 'activity':
      return { title: 'Activity', tab: 'activity', back: null, layout: 'list' };
    case 'create':
      if (second && FORM_TITLE[second]) return { title: FORM_TITLE[second], tab: 'create', back: FIELD_PATHS.home, layout: 'form' };
      if (second === 'work') return detail('Record finished work', 'create', FIELD_PATHS.create);
      return { title: 'Create', tab: 'create', back: null, layout: 'detail' };
    case 'areas':
      return { title: second ?? 'Risk area', tab: null, back: FIELD_PATHS.home, layout: 'form' };
    case 'events':
    case 'requests':
    case 'inspections':
      return detail(second ?? 'Activity', 'activity', FIELD_PATHS.activity);
    case 'spans':
      return detail('Cable', null, FIELD_PATHS.map);
    case 'profile':
      return detail('Profile', null, FIELD_PATHS.home);
    default:
      return detail('Field Team', null, FIELD_PATHS.home);
  }
}

/** How far a request got: 1 sent, 3 approved with a date, 4 installed. */
export const trackerStep = (stage: RequestStage | null) => (stage === 'Completed' ? 4 : stage === 'Approved' ? 3 : stage === 'Requested' ? 1 : 0);

/** The form that records the work of a task, or null when there is nothing left to record. */
export function taskForm(task: Pick<Task, 'type' | 'status' | 'sourceId' | 'id'>): string | null {
  if (task.status === 'done') return null;
  return task.type === 'installation' ? FIELD_PATHS.install(task.sourceId) : task.type === 'inspection' ? FIELD_PATHS.inspect(task.id) : null;
}

/** Where something a person sent opens. */
export function sentLink(item: Pick<SentItem, 'target'>): string | null {
  if (!item.target) return null;
  const { type, id } = item.target;
  return type === 'event' ? FIELD_PATHS.event(id) : type === 'request' ? FIELD_PATHS.request(id) : type === 'inspection' ? FIELD_PATHS.inspection(id) : type === 'task' ? FIELD_PATHS.task(id) : FIELD_PATHS.span(id);
}

/** Addresses of the earlier version of the app, and where they are now. Null when an address is current. */
export function movedFieldPath(pathname: string, search = ''): string | null {
  const [first, second, third] = pathname.replace(/\/+$/, '').split('/').slice(2).map(decodeURIComponent);
  if (first === 'requests' && !second) return FIELD_PATHS.activityShown('rollers');
  if (first === 'requests' && second === 'new') return `/field/create/roller${search}`;
  if (first === 'schedule') return second && third === 'record' ? FIELD_PATHS.install(second) : FIELD_PATHS.tasksShown('upcoming');
  if (first === 'inspect' && second) return FIELD_PATHS.inspect(second);
  return null;
}
