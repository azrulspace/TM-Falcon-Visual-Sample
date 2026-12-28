/**
 * Writes of the field app. Each write runs at once when the device is online, or waits in the
 * offline queue and is sent in order when it is online again. Every write goes through the API of
 * the store that owns the record, so the Admin pages read the same data.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import { useEvents } from '@/contexts/EventsContext';
import { useToast } from '@/contexts/ToastContext';
import { assetsApi } from '@/features/assets/hooks';
import { deterrentApi, useDeterrent } from '@/features/deterrent/store';
import type { InspectionDecision, InspectionPlan, NewInspectionInput, NewObservationInput } from '@/features/deterrent/types';
import type { ManualEventInput } from '@/features/manualEvents/types';
import { preventiveApi, usePreventive } from '@/features/preventive/store';
import type { NewRequestInput } from '@/features/preventive/types';
import type { UserRole } from '@/lib/permissions';
import type { BlockedInput } from './blocked';
import { blockedStore } from './blockedStore';
import { fieldInspectionStore } from './inspectionStore';
import type { QueueHandlers } from './queue';
import { queueStore } from './queueStore';
import { installationTaskId, splitLength } from './rules';
import type { InspectionItemInput, QueuedAction } from './types';

type Actor = { name: string; role: UserRole };

export interface EventPayload {
  input: ManualEventInput;
  actor: Actor;
}

export interface InspectionPayload {
  taskId: string;
  spanId: string | null;
  items: InspectionItemInput[];
  /** One event per item marked Issue, in item order. */
  issueEvents: ManualEventInput[];
  actor: Actor;
  /** The roller inspection this task comes from. Completed as Good when every item passed. */
  inspectionId?: string;
  today?: string;
  /** Events already created, so a retry does not create them again. */
  createdEventIds?: string[];
  recordId?: string;
  completed?: boolean;
}

export interface InstallationPayload {
  requestId: string;
  siteId: string;
  cableId: string;
  lat: number;
  lng: number;
  installedAt: string;
  rollerCount: number;
  lengthM: number;
  photosBefore: string[];
  photosAfter: string[];
  /** Rollers already saved, so a retry does not add them again. */
  created?: Array<{ id: string; code: string; installedAt: string }>;
  recorded?: boolean;
  inspected?: string[];
}

export interface ReviewPayload {
  inspectionId: string;
  decision: InspectionDecision;
  note: string;
  plan?: InspectionPlan;
}

export interface BlockedPayload {
  input: BlockedInput;
  actor: Actor;
}

export interface InspectionRequestPayload extends NewInspectionInput {
  /** A returned request that is sent again with a new reason. */
  againId?: string;
}

export type SubmitResult<T> = { queued: true } | { queued: false; result: T };

interface FieldActionsValue {
  online: boolean;
  pending: QueuedAction[];
  syncing: boolean;
  sendEvent(payload: EventPayload): Promise<SubmitResult<{ id: string }>>;
  sendRequest(input: NewRequestInput, label: string): Promise<SubmitResult<{ id: string }>>;
  sendObservation(input: NewObservationInput, label: string): Promise<SubmitResult<{ id: string }>>;
  sendInspectionRequest(input: InspectionRequestPayload, label: string): Promise<SubmitResult<{ id: string }>>;
  /** Set the date of an inspection request, return it or reject it. */
  sendReview(payload: ReviewPayload, label: string): Promise<SubmitResult<{ id: string }>>;
  sendInspection(payload: InspectionPayload, label: string): Promise<SubmitResult<{ id: string; createdEventIds: string[] }>>;
  sendInstallation(payload: InstallationPayload, label: string): Promise<SubmitResult<{ rollerCodes: string[] }>>;
  /** Tell the Operator that a job cannot be done, and why. The job stays open. */
  sendBlocked(payload: BlockedPayload, label: string): Promise<SubmitResult<{ id: string }>>;
  syncNow(): Promise<void>;
}

const FieldActionsContext = createContext<FieldActionsValue | null>(null);

const readOnline = () => (typeof navigator === 'undefined' ? true : navigator.onLine);

export function FieldActionsProvider({ children }: { children: ReactNode }) {
  const { createManualEvent } = useEvents();
  const { addToast } = useToast();
  // Keeps the role in use on the preventive and deterrent writes.
  usePreventive();
  useDeterrent();
  const queue = useSyncExternalStore(queueStore.subscribe, queueStore.getSnapshot, queueStore.getSnapshot);
  const [online, setOnline] = useState(readOnline);

  const createEvent = useCallback(
    async ({ input, actor }: EventPayload) => {
      const result = await createManualEvent(input, actor);
      if (!result.ok) throw new Error(result.error);
      return { id: result.event.id };
    },
    [createManualEvent],
  );

  // Each handler takes a payload and a way to save its progress, so a retry starts where it stopped.
  const handlers = useMemo(() => {
    const inspection = async (payload: InspectionPayload, save: (next: InspectionPayload) => void) => {
      let state = { ...payload, createdEventIds: [...(payload.createdEventIds ?? [])] };
      for (const input of payload.issueEvents.slice(state.createdEventIds.length)) {
        const { id } = await createEvent({ input, actor: payload.actor });
        state = { ...state, createdEventIds: [...state.createdEventIds, id] };
        save(state);
      }
      if (!state.recordId) {
        const record = fieldInspectionStore.save({ taskId: payload.taskId, spanId: payload.spanId, items: payload.items, createdEventIds: state.createdEventIds }, payload.actor);
        state = { ...state, recordId: record.id };
        save(state);
      }
      // A roller inspection gets its condition only when every item passed; an issue goes to the operators as an event.
      if (payload.inspectionId && payload.today && !state.completed && payload.items.every((item) => item.result === 'pass')) {
        await deterrentApi.completeInspection(payload.inspectionId, { condition: 'Good', inspectedAt: payload.today, findings: `Field inspection ${state.recordId}: ${payload.items.map((item) => item.label).join(', ')}.` });
        state = { ...state, completed: true };
        save(state);
      }
      blockedStore.close(payload.taskId);
      return { id: state.recordId!, createdEventIds: state.createdEventIds };
    };
    const installation = async (payload: InstallationPayload, save: (next: InstallationPayload) => void) => {
      let state = { ...payload, created: [...(payload.created ?? [])], inspected: [...(payload.inspected ?? [])] };
      const lengths = splitLength(payload.lengthM, payload.rollerCount);
      for (const lengthM of lengths.slice(state.created.length)) {
        const roller = await assetsApi.createProtection({ typeCode: 'ROL', siteId: payload.siteId, cableId: payload.cableId, lat: payload.lat, lng: payload.lng, lengthM, installedAt: payload.installedAt, note: `Installed for ${payload.requestId} from the field app.` });
        state = { ...state, created: [...state.created, { id: roller.id, code: roller.code, installedAt: roller.installedAt }] };
        save(state);
      }
      const [first] = state.created;
      if (!state.recorded) {
        await preventiveApi.actOnRequest(payload.requestId, 'record', {
          record: {
            rollerCode: first.code,
            protectionId: first.id,
            rollerCount: payload.rollerCount,
            protectedLengthM: payload.lengthM,
            rollerCodes: state.created.map((item) => item.code),
            photosBefore: payload.photosBefore,
            photosAfter: payload.photosAfter,
          },
        });
        state = { ...state, recorded: true };
        save(state);
      }
      for (const roller of state.created.filter((item) => !state.inspected.includes(item.id))) {
        await deterrentApi.recordInstalled(roller.id, roller.installedAt);
        state = { ...state, inspected: [...state.inspected, roller.id] };
        save(state);
      }
      blockedStore.close(installationTaskId(payload.requestId));
      return { rollerCodes: state.created.map((item) => item.code) };
    };
    return {
      event: (payload: EventPayload) => createEvent(payload),
      request: async (input: NewRequestInput) => ({ id: (await preventiveApi.createRequest(input)).id }),
      observation: async (input: NewObservationInput) => ({ id: (await deterrentApi.recordObservation(input)).id }),
      inspectionRequest: async ({ againId, ...input }: InspectionRequestPayload) => ({ id: (await (againId ? deterrentApi.resendInspection(againId, input.reason) : deterrentApi.requestInspection(input))).id }),
      review: async (payload: ReviewPayload) => ({ id: (await deterrentApi.reviewInspection(payload.inspectionId, payload.decision, payload.note, payload.plan)).id }),
      blocked: async ({ input, actor }: BlockedPayload) => ({ id: blockedStore.save(input, actor).id }),
      inspection,
      installation,
    };
  }, [createEvent]);

  const queueHandlers = useMemo<QueueHandlers>(
    () => ({
      event: (payload) => handlers.event(payload as EventPayload),
      request: (payload) => handlers.request(payload as NewRequestInput),
      observation: (payload) => handlers.observation(payload as NewObservationInput),
      inspection_request: (payload) => handlers.inspectionRequest(payload as InspectionRequestPayload),
      inspection_review: (payload) => handlers.review(payload as ReviewPayload),
      blocked: (payload) => handlers.blocked(payload as BlockedPayload),
      inspection: (payload, item) => handlers.inspection(payload as InspectionPayload, (next) => queueStore.update(item.id, next)),
      installation: (payload, item) => handlers.installation(payload as InstallationPayload, (next) => queueStore.update(item.id, next)),
    }),
    [handlers],
  );

  // A write that failed online keeps its progress here, so pressing save again does not repeat it.
  const progress = useRef(new Map<string, unknown>());

  const run = useCallback(
    async <T,>(kind: QueuedAction['kind'], label: string, payload: unknown, key: string, direct: (payload: never, save: (next: unknown) => void) => Promise<T>): Promise<SubmitResult<T>> => {
      if (!readOnline()) {
        queueStore.enqueue(kind, label, payload);
        return { queued: true };
      }
      const start = progress.current.get(key) ?? payload;
      const result = await direct(start as never, (next) => progress.current.set(key, next));
      progress.current.delete(key);
      return { queued: false, result };
    },
    [],
  );

  const syncNow = useCallback(async () => {
    if (!readOnline() || queueStore.getSnapshot().items.length === 0) return;
    const { sent, failed } = await queueStore.flush(queueHandlers);
    if (sent > 0) addToast('success', `Sent ${sent} waiting ${sent === 1 ? 'item' : 'items'}.`);
    if (failed > 0) addToast('error', 'Something was not sent. Open Sent to try again.');
  }, [queueHandlers, addToast]);

  useEffect(() => {
    const update = () => {
      setOnline(readOnline());
      if (readOnline()) void syncNow();
    };
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    void syncNow();
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
    // Sync once on mount and on every change of connection.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const value = useMemo<FieldActionsValue>(
    () => ({
      online,
      pending: queue.items,
      syncing: queue.syncing,
      sendEvent: (payload) => run('event', `Event: ${payload.input.description.slice(0, 40)}`, payload, `event`, (p: EventPayload) => handlers.event(p)),
      sendRequest: (input, label) => run('request', label, input, `request`, (p: NewRequestInput) => handlers.request(p)),
      sendObservation: (input, label) => run('observation', label, input, `observation`, (p: NewObservationInput) => handlers.observation(p)),
      sendInspectionRequest: (input, label) => run('inspection_request', label, input, `inspection_request`, (p: InspectionRequestPayload) => handlers.inspectionRequest(p)),
      sendReview: (payload, label) => run('inspection_review', label, payload, `inspection_review:${payload.inspectionId}`, (p: ReviewPayload) => handlers.review(p)),
      sendInspection: (payload, label) => run('inspection', label, payload, `inspection:${payload.taskId}`, (p: InspectionPayload, save) => handlers.inspection(p, save as (next: InspectionPayload) => void)),
      sendInstallation: (payload, label) => run('installation', label, payload, `installation:${payload.requestId}`, (p: InstallationPayload, save) => handlers.installation(p, save as (next: InstallationPayload) => void)),
      sendBlocked: (payload, label) => run('blocked', label, payload, `blocked:${payload.input.taskId}`, (p: BlockedPayload) => handlers.blocked(p)),
      syncNow,
    }),
    [online, queue, run, handlers, syncNow],
  );

  return <FieldActionsContext.Provider value={value}>{children}</FieldActionsContext.Provider>;
}

/** The writes of the field app and the state of the offline queue. */
export function useFieldActions() {
  const value = useContext(FieldActionsContext);
  if (!value) throw new Error('useFieldActions must be used inside FieldActionsProvider.');
  return value;
}
