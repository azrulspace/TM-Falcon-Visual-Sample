import React, { createContext, useContext, useState, useCallback, useMemo, useEffect } from 'react';
import { events as initialEventsData, type FalconEvent, type EventTimelineEntry } from '@/data/events';
import { aiLevelOf } from '@/data/eventSelectors';
import { EVENTS_CFG } from '@/data/eventsConfig';
import { MANUAL_EVENT_CFG } from '@/features/manualEvents/config';
import { ManualEventError } from '@/features/manualEvents/localAdapter';
import { buildManualEvent, nextEventSeq } from '@/features/manualEvents/rules';
import { manualEventsStore } from '@/features/manualEvents/store';
import type { ManualEventInput } from '@/features/manualEvents/types';
import { THREAT_TAG_IDS } from '@/features/threats/config';
import { tagsApi } from '@/features/tags/store';
import { historyLine } from '@/features/eventRisk/rules';
import { eventRiskStore, useEventRiskState } from '@/features/eventRisk/store';
import type { AckLevel } from '@/features/eventRisk/types';
import type { UserRole } from '@/lib/permissions';
import { useToast } from './ToastContext';
import { useOverview } from './OverviewContext';

interface UndoSnapshot {
  events: FalconEvent[];
  description: string;
}

/** What the person chose in the acknowledge dialog (TFV 342). */
export interface AcknowledgeRisk {
  level: AckLevel | null;
  reason: string;
  actor: string;
  role: UserRole;
}

export interface EventsContextType {
  events: FalconEvent[];
  /** Acknowledges a New event. With `risk`, the level and reason are saved and can no longer change (TFV 342). */
  acknowledgeEvent: (id: string, risk?: AcknowledgeRisk) => void;
  bulkAcknowledge: (ids: string[]) => void;
  createCaseForEvent: (id: string, details?: { title?: string; priority?: string; owner?: string; notes?: string }) => string;
  dismissEvent: (id: string, reason?: string) => void;
  assignEvent: (id: string, assignee: string) => void;
  /** Marks an event as reviewed (staging Review button) */
  reviewEvent: (id: string) => void;
  /**
   * Creates a manual event (TFV 358): one event row with origin manual, its tags (one Tag history
   * record each) and, when asked, its acknowledgement by the creator, in one save.
   */
  createManualEvent: (input: ManualEventInput, actor: { name: string; role: UserRole }) => Promise<CreateManualEventResult>;
  // Undo
  canUndo: boolean;
  undoLastAction: () => void;
  // Live Simulation
  incomingNewEventsCount: number;
  mergeNewEvents: () => void;
  refreshEvents: () => void;
  isRefreshing: boolean;
}

export type CreateManualEventResult =
  | { ok: true; event: FalconEvent; warnings: string[] }
  | { ok: false; error: string; fields?: Record<string, string> };

const EventsContext = createContext<EventsContextType | undefined>(undefined);

export const EventsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Manual events saved in this browser come first; the camera seed follows (TFV 358).
  const [baseEvents, setEvents] = useState<FalconEvent[]>(() => [...manualEventsStore.getSnapshot().records.map(buildManualEvent), ...initialEventsData]);
  // Levels set at acknowledge are kept in their own store and merged in, so every page reads them.
  // A saved acknowledgement also means the event is acknowledged after a reload.
  const riskDoc = useEventRiskState();
  const events = useMemo(() => {
    if (!riskDoc.acknowledgements.length) return baseEvents;
    return baseEvents.map((e) => {
      const ack = eventRiskStore.get(e.id);
      if (!ack) return e;
      const { eventId: _eventId, ...riskAck } = ack;
      const acknowledged = e.state === 'New' ? { state: 'Acknowledged' as const, status: 'Acknowledged' as const, overSla: false } : {};
      // Seed acknowledgements already carry their history line in the timeline below.
      return { ...e, ...acknowledged, riskAck };
    });
  }, [baseEvents, riskDoc]);
  const [undoStack, setUndoStack] = useState<UndoSnapshot[]>([]);
  const [incomingNewEventsCount, setIncomingNewEventsCount] = useState<number>(0);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const { addToast } = useToast();
  const overview = useOverview();

  const pushUndo = useCallback((description: string, prevEvents: FalconEvent[]) => {
    setUndoStack((prev) => [...prev.slice(-9), { events: prevEvents, description }]);
  }, []);

  const undoLastAction = useCallback(() => {
    if (undoStack.length === 0) return;
    const last = undoStack[undoStack.length - 1];
    setEvents(last.events);
    setUndoStack((prev) => prev.slice(0, -1));
    addToast('info', `Undid: ${last.description}`);
  }, [undoStack, addToast]);

  // Acknowledge single event. The risk level is saved first: if it is refused, nothing changes.
  const acknowledgeEvent = useCallback((id: string, risk?: AcknowledgeRisk) => {
    const target = baseEvents.find((e) => e.id === id);
    const ack = risk && target ? eventRiskStore.acknowledge({ eventId: id, aiLevel: aiLevelOf(target), level: risk.level, reason: risk.reason, source: target.origin === 'manual' ? 'manual' : 'ai' }, { name: risk.actor, role: risk.role }) : null;
    setEvents((prev) => {
      pushUndo(`Acknowledge ${id}`, prev);
      return prev.map((e) => {
        if (e.id === id) {
          const entries: EventTimelineEntry[] = [
            { id: `t-ack-${Date.now()}`, icon: 'acknowledged', text: 'Acknowledged by operator', actor: risk?.actor ?? 'Ahmad Syukri', time: 'Just now' },
          ];
          // The risk line sits above the acknowledge line (TFV 342 FR 9).
          if (ack) entries.unshift({ id: `t-risk-${Date.now()}`, icon: 'acknowledged', text: historyLine(ack), actor: ack.by, time: 'Just now' });
          return {
            ...e,
            state: 'Acknowledged',
            status: 'Acknowledged',
            overSla: false,
            timeline: [...entries, ...(e.timeline || [])],
          };
        }
        return e;
      });
    });
    addToast('success', `${id} acknowledged.`);
  }, [addToast, pushUndo, baseEvents]);

  // Bulk Acknowledge
  const bulkAcknowledge = useCallback((ids: string[]) => {
    if (ids.length === 0) return;
    setEvents((prev) => {
      pushUndo(`Acknowledge ${ids.length} events`, prev);
      const set = new Set(ids);
      return prev.map((e) => {
        if (set.has(e.id)) {
          const newEntry: EventTimelineEntry = {
            id: `t-ack-${Date.now()}-${e.id}`,
            icon: 'acknowledged',
            text: 'Acknowledged via batch triage',
            actor: 'Ahmad Syukri',
            time: 'Just now',
          };
          return {
            ...e,
            state: 'Acknowledged',
            status: 'Acknowledged',
            overSla: false,
            timeline: [newEntry, ...(e.timeline || [])],
          };
        }
        return e;
      });
    });
    addToast('success', `${ids.length} events acknowledged.`);
  }, [addToast, pushUndo]);

  // Create Case for Single Event
  const createCaseForEvent = useCallback((id: string, details?: { title?: string; priority?: string; owner?: string; notes?: string }) => {
    const caseId = `CAS-${Math.floor(1000 + Math.random() * 9000)}`;
    setEvents((prev) => {
      pushUndo(`Created case ${caseId} for ${id}`, prev);
      return prev.map((e) => {
        if (e.id === id) {
          const newEntry: EventTimelineEntry = {
            id: `t-case-${Date.now()}`,
            icon: 'case',
            text: `Field case ${caseId} created${details?.title ? `: ${details.title}` : ''}`,
            actor: details?.owner || 'Ahmad Syukri',
            time: 'Just now',
          };
          return {
            ...e,
            state: 'In case',
            status: 'In case',
            caseId,
            assignee: details?.owner || 'Field Team Alpha',
            timeline: [newEntry, ...(e.timeline || [])],
          };
        }
        return e;
      });
    });
    addToast('success', `Case ${caseId} created and linked to ${id}.`);
    return caseId;
  }, [addToast, pushUndo]);

  // Dismiss / Resolve Event
  const dismissEvent = useCallback((id: string, reason = 'False positive detection') => {
    setEvents((prev) => {
      pushUndo(`Resolved ${id}`, prev);
      return prev.map((e) => {
        if (e.id === id) {
          const newEntry: EventTimelineEntry = {
            id: `t-dsm-${Date.now()}`,
            icon: 'resolved',
            text: `Resolved: ${reason}`,
            actor: 'Ahmad Syukri',
            time: 'Just now',
          };
          return {
            ...e,
            state: 'Resolved',
            status: 'Resolved',
            timeline: [newEntry, ...(e.timeline || [])],
          };
        }
        return e;
      });
    });
    addToast('info', `${id} resolved.`);
  }, [addToast, pushUndo]);

  // Assign Event
  const assignEvent = useCallback((id: string, assignee: string) => {
    setEvents((prev) => {
      pushUndo(`Assigned ${id} to ${assignee}`, prev);
      return prev.map((e) => {
        if (e.id === id) {
          const newEntry: EventTimelineEntry = {
            id: `t-asn-${Date.now()}`,
            icon: 'assigned',
            text: `Assigned to ${assignee}`,
            actor: 'Ahmad Syukri',
            time: 'Just now',
          };
          return {
            ...e,
            state: 'Acknowledged',
            status: 'Acknowledged',
            assignee,
            timeline: [newEntry, ...(e.timeline || [])],
          };
        }
        return e;
      });
    });
    addToast('success', `${id} assigned to ${assignee}.`);
  }, [addToast, pushUndo]);

  // Create manual event (TFV 358)
  const createManualEvent = useCallback(
    async (input: ManualEventInput, actor: { name: string; role: UserRole }): Promise<CreateManualEventResult> => {
      await new Promise((resolve) => setTimeout(resolve, MANUAL_EVENT_CFG.simulatedLatencyMs));
      let record;
      try {
        const uuid = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `manual-${Date.now()}`;
        record = manualEventsStore.create(input, actor, { seq: nextEventSeq(baseEvents), uuid }, Object.values(THREAT_TAG_IDS));
      } catch (error) {
        if (error instanceof ManualEventError) return { ok: false, error: error.message, fields: error.fields };
        return { ok: false, error: 'Could not create the event. Try again.' };
      }
      const created = buildManualEvent(record);
      const warnings: string[] = [];
      const extra: EventTimelineEntry[] = [];
      // Each tag set on create writes a normal Tag history record (FR 11, AC 18).
      for (const tagId of record.tagIds) {
        try {
          await (record.reportSource === 'field_report' ? tagsApi.addReportTag(created.id, tagId) : tagsApi.addEventTag(created.id, tagId));
        } catch {
          warnings.push(`The tag ${tagId.replace('tag_', '')} could not be added. Add it on the event.`);
        }
      }
      // Acknowledge on create: the acknowledgement by the creator is saved with the event (FR 17).
      if (input.acknowledge) {
        try {
          eventRiskStore.acknowledge({ eventId: created.id, aiLevel: record.level, level: record.level, reason: '', source: 'manual' }, actor);
          extra.push({ id: `t-ack-${created.id}`, icon: 'acknowledged', text: 'Acknowledged on create', actor: actor.name, time: record.createdAt });
        } catch {
          warnings.push('The event was created but not acknowledged. Acknowledge it from the event.');
        }
      }
      const event: FalconEvent = { ...created, timeline: [...extra, ...created.timeline] };
      setEvents((prev) => [event, ...prev]);
      return { ok: true, event, warnings };
    },
    [baseEvents],
  );

  // Review event (staging Review action)
  const reviewEvent = useCallback((id: string) => {
    setEvents((prev) => {
      pushUndo(`Review ${id}`, prev);
      return prev.map((e) => {
        if (e.id.toLowerCase() === id.toLowerCase()) {
          const newEntry: EventTimelineEntry = {
            id: `t-rev-${Date.now()}`,
            icon: 'acknowledged',
            text: 'Marked as reviewed',
            actor: 'Ahmad Syukri',
            time: 'Just now',
          };
          return {
            ...e,
            state: 'Acknowledged',
            status: 'Acknowledged',
            overSla: false,
            timeline: [newEntry, ...(e.timeline || [])],
          };
        }
        return e;
      });
    });
    addToast('success', `${id} marked as reviewed.`);
  }, [addToast, pushUndo]);

  // Merge simulated incoming new events
  const mergeNewEvents = useCallback(() => {
    setIncomingNewEventsCount(0);
    addToast('info', 'Incoming live events merged into inbox.');
  }, [addToast]);

  // Manual refresh with shimmer animation
  const refreshEvents = useCallback(() => {
    setIsRefreshing(true);
    setTimeout(() => {
      setIsRefreshing(false);
      addToast('info', 'Events refreshed.');
    }, EVENTS_CFG.simulatedLatencyMs);
  }, [addToast]);

  // Periodic incoming event simulation when live stream is active
  useEffect(() => {
    if (overview.liveState !== 'live') return;
    const interval = setInterval(() => {
      setIncomingNewEventsCount((c) => (c < 9 ? c + 1 : c));
    }, 45000); // simulate a new event every 45s if live
    return () => clearInterval(interval);
  }, [overview.liveState]);

  return (
    <EventsContext.Provider
      value={{
        events,
        acknowledgeEvent,
        bulkAcknowledge,
        createCaseForEvent,
        dismissEvent,
        assignEvent,
        reviewEvent,
        createManualEvent,
        canUndo: undoStack.length > 0,
        undoLastAction,
        incomingNewEventsCount,
        mergeNewEvents,
        refreshEvents,
        isRefreshing,
      }}
    >
      {children}
    </EventsContext.Provider>
  );
};

export const useEvents = () => {
  const context = useContext(EventsContext);
  if (!context) throw new Error('useEvents must be used within an EventsProvider');
  return context;
};
