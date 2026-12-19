import { generateSnapshotSvg } from './mockEventsGenerator.ts';
import type { EventAiRecord, RiskLevel } from './eventAiRules.ts';
import { generateEventSeed, type SeedAcknowledgement, type SeedEvent, type SeedVendor } from './eventSeed.ts';
import { EVENTS_CFG, readSeedProfile } from './eventsConfig.ts';
import { buildAnimalSnapshot, buildSelangorCameraEvents } from './stagingAnimalEvents.ts';
import { buildManualEvent } from '../features/manualEvents/rules.ts';
import type { ThreatId } from '../features/threats/types.ts';
import type { EvidenceFile } from '../features/manualEvents/types.ts';
import { getServerNow } from '../lib/dateTime.ts';
import { historyLine } from '../features/eventRisk/rules.ts';

export interface EventTimelineEntry {
  id: string;
  icon: 'received' | 'classified' | 'acknowledged' | 'case' | 'assigned' | 'note' | 'dismissed' | 'resolved';
  text: string;
  actor: string;
  time: string;
}

export interface FalconEvent {
  id: string;
  /** Site the event belongs to (site register id). */
  siteId?: string;
  captured: string;
  receivedAt: string;
  type: string;
  device: string | null;
  deviceStatus?: 'online' | 'offline' | 'stale';
  asset: string;
  assetType?: string;
  poles?: [string, string];
  /** The AI risk level. It never changes; the level set at acknowledge lives in riskAck (TFV 342). */
  priority: 'Critical' | 'High' | 'Medium' | 'Low';
  /** False for an event the AI did not rate. Its priority is then not shown or counted. */
  aiRated?: false;
  /** Risk level set when the event was acknowledged, merged in by EventsContext. */
  riskAck?: {
    level: 'High' | 'Medium' | 'Low' | null;
    aiLevel: 'Critical' | 'High' | 'Medium' | 'Low' | null;
    reason?: string;
    by: string;
    at: string;
  };
  state: 'New' | 'Acknowledged' | 'In case' | 'Resolved';
  status: 'New' | 'Acknowledged' | 'In case' | 'Resolved';
  caseId: string | null;
  source: 'Edge service' | 'Manual' | 'Field report' | 'Partner feed' | 'Simulation';
  site?: string;
  ruleCode: string;
  vendorCode: string;
  observed: string;
  detection: string;
  assignee: string | null;
  slaMinutes: number;
  unacknowledgedDuration: string;
  overSla: boolean;
  snapshots: string[];
  rawJson: Record<string, unknown>;
  timeline: EventTimelineEntry[];
  location?: {
    lat: number;
    lng: number;
    coordinatesText: string;
    /** Address shown on the map chip. */
    label?: string;
  };
  /** Internal id used in links (/events/<uuid>). `id` is the display code, for example EVT 0554. */
  uuid?: string;
  seq?: number;
  ingestedAt?: string;
  observedAt?: string | null;
  /** The free key and value map Edge sends (SCRUM 438). All values are text. */
  attributes?: Record<string, string>;
  /** Stored once at ingest by riskLevelOf. Never changes. */
  riskLevel?: RiskLevel | null;
  /** Read model built by aiRecordOf, null when the event has no ai keys. */
  ai?: EventAiRecord | null;
  /** Raw vendor block, shown only in Vendor data. */
  vendor?: SeedVendor;
  /** Dismissed events show as Resolved in the status column. */
  dismissed?: boolean;
  /** The one threat of the event: from its device, or from the first tag of a manual event (TFV 357, TFV 358). */
  threatId?: ThreatId;
  /** Event origin. `manual` events are recorded by an operator and have no device (TFV 358). */
  origin?: 'camera' | 'manual';
  /** Who created a manual event, and when (FR 12). */
  createdBy?: string;
  createdAt?: string;
  /** What was reported, for a manual event. */
  description?: string;
  /** Uploaded evidence of a manual event: the snapshot kind photo and the video kind file. */
  manualEvidence?: { photo: EvidenceFile | null; video: EvidenceFile | null };
}

const ACTOR_SYSTEM = 'Edge service';

function snapshotFor(e: SeedEvent): string[] {
  const stamp = e.capturedAt.slice(0, 19).replace('T', ' ');
  const first = /monkey/i.test(e.type) ? '/monkey-fiber.jpg' : /person|people/i.test(e.type) ? '/evt-0440-kt001.jpg' : generateSnapshotSvg(e.code, e.type, e.deviceId, stamp, 1);
  return [first, generateSnapshotSvg(e.code, e.type, e.deviceId, stamp, 2), generateSnapshotSvg(e.code, e.type, e.deviceId, stamp, 3)];
}

/** Maps one seed record to the event shape the pages read. */
export function toFalconEvent(e: SeedEvent, ack?: SeedAcknowledgement): FalconEvent {
  const level = e.riskLevel ?? null;
  const priority: FalconEvent['priority'] = level === 'high' ? 'High' : level === 'medium' ? 'Medium' : 'Low';
  const state: FalconEvent['state'] = e.caseId ? 'In case' : e.ackState === 'acknowledged' ? 'Acknowledged' : e.ackState === 'dismissed' ? 'Resolved' : 'New';
  const timeline: EventTimelineEntry[] = [];
  if (e.caseId) timeline.push({ id: `t4-${e.code}`, icon: 'case', text: `Linked to case ${e.caseId}`, actor: ack?.by ?? ACTOR_SYSTEM, time: ack?.at ?? e.receivedAt });
  if (ack && ack.level !== ack.aiLevel) timeline.push({ id: `t3r-${e.code}`, icon: 'acknowledged', text: historyLine(ack), actor: ack.by, time: ack.at });
  if (ack) timeline.push({ id: `t3-${e.code}`, icon: 'acknowledged', text: 'Acknowledged by operator', actor: ack.by, time: ack.at });
  if (e.ackState === 'dismissed') timeline.push({ id: `t5-${e.code}`, icon: 'dismissed', text: 'Dismissed: no action needed', actor: 'Aisha Rahman', time: new Date(new Date(e.receivedAt).getTime() + 45 * 60_000).toISOString() });
  timeline.push({ id: `t2-${e.code}`, icon: 'classified', text: `Rule ${e.detectionName} matched on channel ${e.vendor.channel.split(' · ')[0]}`, actor: ACTOR_SYSTEM, time: e.receivedAt });
  timeline.push({ id: `t1-${e.code}`, icon: 'received', text: `Event received from ${e.deviceId}`, actor: ACTOR_SYSTEM, time: e.receivedAt });
  return {
    id: e.code,
    uuid: e.uuid,
    seq: e.seq,
    siteId: 'site-tpg',
    captured: e.capturedAt,
    receivedAt: e.receivedAt,
    ingestedAt: e.ingestedAt,
    observedAt: e.observedAt,
    type: e.type,
    device: e.deviceId,
    threatId: e.threatId,
    origin: 'camera',
    deviceStatus: e.deviceStatus,
    // Staging camera events name no affected asset.
    asset: '',
    priority,
    ...(level ? {} : { aiRated: false as const }),
    riskLevel: level,
    ai: e.ai,
    attributes: e.attributes,
    vendor: e.vendor,
    state,
    status: state,
    dismissed: e.ackState === 'dismissed' || undefined,
    caseId: e.caseId,
    source: 'Edge service',
    ruleCode: e.vendor.rule,
    vendorCode: e.vendor.code,
    observed: 'Not supplied',
    detection: e.detectionName,
    assignee: e.caseId ? 'Field Team Alpha' : null,
    slaMinutes: 30,
    unacknowledgedDuration: '',
    overSla: false,
    snapshots: snapshotFor(e),
    // The raw vendor payload: vendor fields first, then the attributes Edge sent.
    rawJson: {
      vendorCode: e.vendor.code,
      rule: e.detectionName,
      ruleId: e.vendor.rule.split(' · ')[1],
      category: e.vendor.category.split(' · ')[0],
      subCategory: e.vendor.category.split(' · ')[1],
      vendorPriority: e.vendor.priority,
      vendorPriorityColor: e.vendor.priorityColor,
      state: e.vendor.state,
      channel: e.vendor.channel.split(' · ')[0],
      channelId: e.vendor.channel.split(' · ')[1],
      channelType: e.vendor.channel.split(' · ')[2],
      ...e.attributes,
    },
    timeline,
    location: {
      lat: e.location.lat,
      lng: e.location.lng,
      coordinatesText: `${e.location.lat.toFixed(6)}, ${e.location.lng.toFixed(6)}`,
      label: 'Jalan Manggis, Teluk Panglima Garang',
    },
  };
}

/** Builds the event list for a profile at a load time. */
export function buildEvents(profile = readSeedProfile(), now: Date = getServerNow()) {
  const seed = generateEventSeed(profile, now);
  const acks = new Map(seed.acknowledgements.map((ack) => [ack.eventId, ack]));
  return { profile, events: seed.events.map((event) => toFalconEvent(event, acks.get(event.code))), acknowledgements: seed.acknowledgements };
}

/** The staging snapshot: the Animal and rodent events, then the events of camera GS6306385. */
export function buildStagingEvents(now: Date = getServerNow()): FalconEvent[] {
  const snapshot = buildAnimalSnapshot(now);
  const acknowledged = new Set(snapshot.acknowledged);
  const manual = snapshot.manual.map((record) => buildManualEvent(record));
  const camera = [...snapshot.camera, ...buildSelangorCameraEvents(now)].map((event) => toFalconEvent(event));
  return [...camera, ...manual]
    .map((event): FalconEvent => {
      if (!acknowledged.has(event.id)) return event;
      const entry: EventTimelineEntry = { id: `t3-${event.id}`, icon: 'acknowledged', text: 'Acknowledged by operator', actor: 'Operator (sample)', time: event.ingestedAt ?? event.captured };
      return { ...event, state: 'Acknowledged', status: 'Acknowledged', timeline: [entry, ...event.timeline] };
    })
    .sort((a, b) => (b.seq ?? 0) - (a.seq ?? 0));
}

/**
 * Base events, generated once per load. Only user changes live in the overlay stores. The staging
 * snapshot comes first; the older seed ends before the first day of the snapshot.
 */
const loadedAt = getServerNow();
const loaded = buildEvents(readSeedProfile(), new Date(loadedAt.getTime() - EVENTS_CFG.olderSeedDays * 86_400_000));
/** Every Animal and rodent event and the events of GS6306385, newest first. */
export const STAGING_EVENTS: FalconEvent[] = buildStagingEvents(loadedAt);
/** The older seed events (EVT-0554 and below), newest first. */
export const SEED_EVENTS_LIST: FalconEvent[] = loaded.events;
export const EVENT_SEED_PROFILE = loaded.profile;
export const EVENT_SEED_ACKNOWLEDGEMENTS: SeedAcknowledgement[] = loaded.acknowledgements;
export const events: FalconEvent[] = [...STAGING_EVENTS, ...SEED_EVENTS_LIST];

/** An event with no AI level that can still be acknowledged with a level (TFV 342 AC 8). */
export const UNRATED_EVENT_ID = events.find((event) => !event.riskLevel && event.state === 'New')?.id ?? 'EVT-0543';

/** Finds an event by its display code or its internal uuid (both resolve on /events/:id). */
export function findEventByRouteId<T extends Pick<FalconEvent, 'id' | 'uuid'>>(list: T[], routeId: string | undefined): T | undefined {
  if (!routeId) return undefined;
  const key = routeId.toLowerCase();
  return list.find((event) => event.id.toLowerCase() === key || event.uuid?.toLowerCase() === key);
}
