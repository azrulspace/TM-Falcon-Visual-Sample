/**
 * Deterministic event seed aligned to staging (309 events, EVT 0554 down to EVT 0246).
 * Generated in memory on every load, relative to the load time, so relative labels stay stable.
 * Pure: no React, no storage. Reached by tests.
 */
import { AI_KEYS, aiRecordOf, riskLevelOf, type EventAiRecord, type RiskLevel } from './eventAiRules.ts';
import { EVENTS_CFG, type EventSeedProfile } from './eventsConfig.ts';
import { earlierThreatOfDevice, seedDeviceFor } from '../features/threats/rules.ts';
import type { ThreatId } from '../features/threats/types.ts';

export interface SeedVendor {
  code: string;
  rule: string;
  category: string;
  priority: string;
  priorityColor: string;
  state: string;
  channel: string;
}

export interface SeedAcknowledgement {
  eventId: string;
  aiLevel: 'High' | 'Medium' | 'Low' | null;
  level: 'High' | 'Medium' | 'Low' | null;
  reason?: string;
  by: string;
  at: string;
}

export interface SeedEvent {
  uuid: string;
  code: string;
  seq: number;
  type: string;
  source: 'Edge service';
  detectionName: string;
  deviceId: string;
  /** Inherited from the device and kept on the record (TFV 357). */
  threatId: ThreatId;
  deviceStatus: 'online' | 'offline' | 'stale';
  asset: string;
  capturedAt: string;
  receivedAt: string;
  ingestedAt: string;
  observedAt: string | null;
  minutesAgo: number;
  location: { lat: number; lng: number };
  attributes: Record<string, string>;
  riskLevel: RiskLevel | null;
  ai: EventAiRecord | null;
  vendor: SeedVendor;
  caseId: string | null;
  ackState: 'pending' | 'acknowledged' | 'dismissed';
}

export interface EventSeed {
  profile: EventSeedProfile;
  events: SeedEvent[];
  acknowledgements: SeedAcknowledgement[];
}

/** mulberry32, so every load gives the same seed. */
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const SEQ_FIRST = 554;
export const SEQ_LAST = 246;
export const codeOf = (seq: number) => `EVT-${String(seq).padStart(4, '0')}`;

/** Events that have a case, newest first. */
export const CASE_EVENT_SEQS = [547, 538, 520, 497, 471, 440, 402, 361, 310, 262] as const;
/** Existing cases, linked in the same order. Seven are source events, three are extra events of a case. */
export const CASE_IDS = ['CAS-0007', 'CAS-0006', 'CAS-0002', 'CAS-0005', 'CAS-0001', 'CAS-0003', 'CAS-0004', 'CAS-0001', 'CAS-0003', 'CAS-0005'] as const;

/** Demo events that prove the PRD scenarios (plain Low events in the staging profile). */
export const DEMO_SEQS = {
  highWithCase: 547,
  high: 546,
  summaryFailed: 545,
  low: 544,
  failed: 543,
  ackedLow: 542,
  ackedNoAi: 541,
  badLevel: 540,
} as const;

/** Users from the existing seeds (tags and acknowledge). */
const USERS = ['Daniel Tan', 'Aisha Rahman', 'Priya Nair'];

const LOW_TYPES = [
  'People walking on the ground',
  'People on the ground near poles',
  'Person on the ground near a pole base',
  'People walking on the ground near the line',
  'Person on the ground near a pole',
  'People on the ground near power line',
  'Person walking near the fence line',
  'Vehicle parked near the pole',
  'People standing near the pole',
  'Motorcycle parked near the pole',
  'Truck parked under the line',
];
const MEDIUM_TYPES = ['Person climbing near the pole base', 'Ladder leaning on the pole', 'Vehicle close to the line corridor', 'Person reaching for the cable', 'Excavator digging near the cable route', 'Crane working near the line'];

/** One plain sentence per activity, in the voice of the summary model. */
const SENTENCES: Record<string, string> = {
  'People walking on the ground': 'People were seen walking on the ground near the power line. None was on the cable or a pole, so they do not pose a danger to the line.',
  'People on the ground near poles': 'People were seen on the ground near the poles. Nobody touched a pole or the cable, so the line is not at risk.',
  'Person on the ground near a pole base': 'A person was seen standing near the base of a pole. The person did not climb or touch the pole.',
  'People walking on the ground near the line': 'People were seen walking on the ground under the line. They stayed on the ground and did not reach the cable.',
  'Person on the ground near a pole': 'A person was seen on the ground near a pole. Nothing suggests contact with the pole or the cable.',
  'People on the ground near power line': 'People were seen moving on the ground near the power line, not on the cables or the pole.',
  'Person walking near the fence line': 'A person was seen walking along the fence line, away from the poles and the cable.',
  'Vehicle parked near the pole': 'A vehicle was parked near the pole. It did not touch the pole and nobody worked on the line.',
  'Person climbing near the pole base': 'A person was seen climbing near the base of the pole. Check that nobody goes up the pole.',
  'Ladder leaning on the pole': 'A ladder was seen leaning on the pole. Someone may try to reach the cable.',
  'Vehicle close to the line corridor': 'A vehicle was seen close to the line corridor. A tall load could reach the cable.',
  'People standing near the pole': 'People were seen standing near the pole. Nobody climbed the pole or reached the cable.',
  'Motorcycle parked near the pole': 'A motorcycle was parked near the pole. It did not touch the pole or the cable.',
  'Truck parked under the line': 'A truck was parked under the line. It did not touch the cable or the pole.',
  'Person reaching for the cable': 'A person was seen reaching up towards the cable. Check that nobody touches the line.',
  'Excavator digging near the cable route': 'An excavator was seen digging close to the cable route. Check that the cable is marked.',
  'Crane working near the line': 'A crane was seen working near the line. A raised boom could reach the cable.',
  'Person on the power cable': 'A person was seen at the power cable close to the pole top.',
  'Person on the pole': 'A person was seen on the pole near the cable.',
  'Person climbing the pole': 'A person was seen climbing the pole towards the cable.',
};

export const SEED_VENDOR: SeedVendor = {
  code: '10002',
  rule: 'KT-001-Motion Detection · 2120020133173923840',
  category: 'alarmCategoryVideo · alarmSubCategoryCamera',
  priority: '1',
  priorityColor: '#F40B0B',
  state: '1',
  channel: 'KT-001 · #55cca1ab95304165a62cf8c40be7e82d · camera',
};

export const DETECTION_NAME = 'KT-001-Motion Detection';
export const AI_MODEL = 'openai/gpt-6-luna-decisions-20261006';
export const AI_SUMMARY_MODEL = 'anthropic/claude-haiku-5.5';
const BASE_LOCATION = { lat: 2.923637, lng: 101.468205 };

/** Cameras that watch a fixed place away from the main camera. */
const CAMERA_POINTS: Record<string, { lat: number; lng: number }> = {
  'DEV-002': { lat: 2.94514, lng: 101.47732 },
  'DEV-006': { lat: 2.90712, lng: 101.44612 },
  'DEV-004': { lat: 2.93799, lng: 101.42857 },
};

/** The seed event placed on a camera that is now offline, so that state shows on an event. */
const SEED_DEVICE_OVERRIDES: Readonly<Record<number, string>> = { [DEMO_SEQS.highWithCase]: 'DEV-004' };

/** A point beside the camera, from the already drawn spread (no extra random draws). */
function cameraPoint(deviceId: string, spread: { lat: number; lng: number }) {
  const anchor = CAMERA_POINTS[deviceId];
  if (!anchor) return spread;
  return {
    lat: +(anchor.lat + (spread.lat - BASE_LOCATION.lat) * 0.08).toFixed(6),
    lng: +(anchor.lng + (spread.lng - BASE_LOCATION.lng) * 0.08).toFixed(6),
  };
}

const DEVICE_INFO: Record<string, { status: SeedEvent['deviceStatus']; asset: string }> = {
  'DEV-001': { status: 'online', asset: 'AST-002' },
  'DEV-002': { status: 'online', asset: 'AST-003' },
  'DEV-003': { status: 'stale', asset: 'AST-004' },
  'DEV-004': { status: 'offline', asset: 'AST-006' },
  'DEV-005': { status: 'online', asset: 'AST-007' },
  'DEV-006': { status: 'online', asset: 'AST-010' },
};

/** Stored attribute order (as Edge sends it). */
const ATTRIBUTE_ORDER = [
  AI_KEYS.model,
  AI_KEYS.status,
  AI_KEYS.summary,
  AI_KEYS.criteria,
  AI_KEYS.riskLevel,
  AI_KEYS.confidence,
  AI_KEYS.summaryModel,
  AI_KEYS.error,
  'detector.counts',
  'detector.labels',
  'detector.status',
  AI_KEYS.probabilities,
  'detector.detected',
  'detector.incidents',
  'detector.watchVersion',
  'detector.schemaVersion',
  'detector.watchCategories',
];

function ordered(values: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const key of ATTRIBUTE_ORDER) if (values[key] !== undefined) out[key] = values[key];
  return out;
}

/** Minutes before load time for each sequence (staging profile). */
export function minutesAgoOf(seq: number): number {
  if (seq === 554) return 23;
  const early: Record<number, number> = { 553: 965, 552: 980, 551: 1000, 550: 1010, 549: 1030, 548: 1045 };
  if (early[seq] !== undefined) return early[seq];
  if (seq >= 524) return Math.round(1060 + ((547 - seq) * (1430 - 1060)) / 23);
  // 278 events, strictly older, the oldest near 45 days ago.
  const index = 523 - seq;
  return Math.round(1500 + (index * (45 * 1440 - 1500)) / 277);
}

export function uuidFrom(rand: () => number): string {
  const hex = () => Math.floor(rand() * 16).toString(16);
  const part = (n: number) => Array.from({ length: n }, hex).join('');
  return `${part(8)}-${part(4)}-4${part(3)}-${'89ab'[Math.floor(rand() * 4)]}${part(3)}-${part(12)}`;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export type AiPlan =
  | { kind: 'none' }
  | { kind: 'failed'; error: string }
  | { kind: 'done'; level: 'Low' | 'Medium' | 'High' | string; summary: boolean; error?: string };

/** The attributes Edge sends for one detection: detector values, then the AI rating when there is one. */
export function aiAttributes(plan: AiPlan, type: string, rand: () => number): Record<string, string> {
  const label = /excavator|crane/i.test(type) ? 'machinery' : /truck|vehicle|motorcycle/i.test(type) ? 'vehicle' : 'person';
  const count = label === 'person' ? 1 + Math.floor(rand() * 3) : 1;
  const detector: Record<string, string> = {
    'detector.counts': JSON.stringify({ [label]: count }),
    'detector.labels': label,
    'detector.status': 'done',
    'detector.detected': 'true',
    'detector.incidents': String(count),
    'detector.watchVersion': '1796134911843',
    'detector.schemaVersion': '9',
    'detector.watchCategories': 'animal,person,machinery,vehicle',
  };
  if (plan.kind === 'none') return ordered(detector);
  if (plan.kind === 'failed') return ordered({ [AI_KEYS.status]: 'failed', [AI_KEYS.criteria]: '3', [AI_KEYS.error]: plan.error, ...detector });
  const level = plan.level;
  let high = 0.01;
  let medium = 0.03 + Math.floor(rand() * 3) / 100;
  let confidence = 0.92 + Math.floor(rand() * 5) / 100;
  if (level === 'Medium') {
    high = 0.1 + Math.floor(rand() * 4) / 100;
    medium = 0.58 + Math.floor(rand() * 6) / 100;
    confidence = 0.58 + Math.floor(rand() * 6) / 100;
  } else if (level === 'High' || level === 'Critical') {
    high = 0.78 + Math.floor(rand() * 8) / 100;
    medium = 0.12;
    confidence = 0.83 + Math.floor(rand() * 6) / 100;
  }
  const low = round2(1 - high - medium);
  const values: Record<string, string> = {
    [AI_KEYS.model]: AI_MODEL,
    [AI_KEYS.status]: 'done',
    [AI_KEYS.criteria]: '3',
    [AI_KEYS.riskLevel]: level,
    [AI_KEYS.confidence]: confidence.toFixed(2),
    [AI_KEYS.probabilities]: JSON.stringify({ High: round2(high), Medium: round2(medium), Low: low }),
    ...detector,
  };
  if (plan.summary) {
    const named = level === 'Critical' ? 'High' : level;
    values[AI_KEYS.summary] = `${named} risk. ${SENTENCES[type] ?? 'The scene was reviewed and nothing else was found.'}`;
    values[AI_KEYS.summaryModel] = AI_SUMMARY_MODEL;
  }
  if (plan.error) values[AI_KEYS.error] = plan.error;
  return ordered(values);
}

const capital = (level: RiskLevel | null) => (level ? ((level[0].toUpperCase() + level.slice(1)) as 'High' | 'Medium' | 'Low') : null);

/** Builds the seed for a profile at a load time. Same inputs, same output. */
export function generateEventSeed(profile: EventSeedProfile, now: Date): EventSeed {
  const rand = mulberry32(EVENTS_CFG.randomSeed);
  const demo = profile === 'demo';
  const rolloutMinutes = EVENTS_CFG.aiRolloutDays * 1440;
  const events: SeedEvent[] = [];

  for (let seq = SEQ_FIRST; seq >= SEQ_LAST; seq--) {
    const minutesAgo = minutesAgoOf(seq);
    const captured = new Date(now.getTime() - minutesAgo * 60_000);
    captured.setSeconds(0, 0);
    const receivedDelay = seq === 554 ? 18 : 1 + Math.floor(rand() * 20);
    const received = new Date(captured.getTime() + receivedDelay * 60_000);
    const uuid = seq === 554 ? 'bf2504f1-18ec-478a-8708-9b3a0975bd0a' : uuidFrom(rand);
    // Kept so the random sequence of the rest of the seed stays the same.
    rand();
    const location =
      seq === 554 ? { ...BASE_LOCATION } : { lat: +(BASE_LOCATION.lat + (rand() - 0.5) * 0.02).toFixed(6), lng: +(BASE_LOCATION.lng + (rand() - 0.5) * 0.02).toFixed(6) };

    // AI plan.
    const aiRoll = rand();
    const levelRoll = rand();
    let plan: AiPlan;
    if (minutesAgo > rolloutMinutes) plan = { kind: 'none' };
    else if (seq >= 549) plan = { kind: 'done', level: 'Low', summary: true };
    else if (aiRoll < 0.04) plan = { kind: 'none' };
    else if (aiRoll < 0.07) plan = { kind: 'failed', error: 'model timeout' };
    else plan = { kind: 'done', level: levelRoll < 0.85 ? 'Low' : 'Medium', summary: true };

    let type: string;
    if (seq >= 549) type = LOW_TYPES[554 - seq];
    else if (plan.kind === 'done' && plan.level === 'Medium') type = MEDIUM_TYPES[Math.floor(rand() * MEDIUM_TYPES.length)];
    else type = LOW_TYPES[Math.floor(rand() * LOW_TYPES.length)];

    if (demo) {
      if (seq === DEMO_SEQS.highWithCase) [type, plan] = ['Person on the power cable', { kind: 'done', level: 'High', summary: true }];
      if (seq === DEMO_SEQS.high) [type, plan] = ['Person climbing the pole', { kind: 'done', level: 'High', summary: true }];
      if (seq === DEMO_SEQS.summaryFailed) [type, plan] = ['Person on the pole', { kind: 'done', level: 'High', summary: false, error: 'summary timeout' }];
      if (seq === DEMO_SEQS.low) [type, plan] = ['People walking on the ground', { kind: 'done', level: 'Low', summary: true }];
      if (seq === DEMO_SEQS.failed) [type, plan] = ['Motion detection', { kind: 'failed', error: 'model timeout' }];
      if (seq === DEMO_SEQS.ackedLow) [type, plan] = ['Person on the power cable', { kind: 'done', level: 'High', summary: true }];
      if (seq === DEMO_SEQS.ackedNoAi) [type, plan] = ['Person climbing near the pole base', { kind: 'none' }];
      if (seq === DEMO_SEQS.badLevel) [type, plan] = ['Ladder leaning on the pole', { kind: 'done', level: 'Critical', summary: true }];
    } else if (Object.values(DEMO_SEQS).includes(seq as never)) {
      plan = { kind: 'done', level: 'Low', summary: true };
      if (MEDIUM_TYPES.includes(type)) type = LOW_TYPES[seq % LOW_TYPES.length];
    }

    // The camera follows the activity (a camera of the matching threat); the event inherits its threat.
    const deviceId = SEED_DEVICE_OVERRIDES[seq] ?? seedDeviceFor(type, seq);
    const device = { id: deviceId, ...(DEVICE_INFO[deviceId] ?? { status: 'online' as const, asset: 'AST-002' }) };
    const attributes = aiAttributes(plan, type, rand);
    const caseIndex = (CASE_EVENT_SEQS as readonly number[]).indexOf(seq);
    events.push({
      uuid,
      code: codeOf(seq),
      seq,
      type,
      source: 'Edge service',
      detectionName: DETECTION_NAME,
      deviceId: device.id,
      threatId: earlierThreatOfDevice(device.id),
      deviceStatus: device.status,
      asset: device.asset,
      capturedAt: captured.toISOString(),
      receivedAt: received.toISOString(),
      ingestedAt: received.toISOString(),
      observedAt: null,
      minutesAgo,
      location: cameraPoint(device.id, location),
      attributes,
      riskLevel: riskLevelOf(attributes),
      ai: aiRecordOf(attributes),
      vendor: SEED_VENDOR,
      caseId: caseIndex >= 0 ? CASE_IDS[caseIndex] : null,
      ackState: caseIndex >= 0 ? 'acknowledged' : 'pending',
    });
  }

  // Acknowledgements: every case event, plus events older than two days, to 34 acknowledged and 21 dismissed.
  const acknowledgements: SeedAcknowledgement[] = [];
  const ackAt = (event: SeedEvent) => new Date(new Date(event.capturedAt).getTime() + (20 + Math.floor(rand() * 161)) * 60_000).toISOString();
  const acknowledge = (event: SeedEvent, extra?: Partial<SeedAcknowledgement>) => {
    event.ackState = 'acknowledged';
    const aiLevel = capital(event.riskLevel);
    acknowledgements.push({ eventId: event.code, aiLevel, level: aiLevel, by: USERS[acknowledgements.length % USERS.length], at: ackAt(event), ...extra });
  };
  events.filter((event) => event.caseId).forEach((event) => acknowledge(event));
  if (demo) {
    const bySeq = (seq: number) => events.find((event) => event.seq === seq)!;
    acknowledge(bySeq(DEMO_SEQS.ackedLow), { level: 'Low', reason: 'Branch only, no contact with the line.', by: USERS[0] });
    acknowledge(bySeq(DEMO_SEQS.ackedNoAi), { level: 'Medium', reason: 'Two people near the pole base, checked on site.', by: USERS[1] });
  }
  const demoSeqs = new Set<number>(Object.values(DEMO_SEQS));
  const pool = events.filter((event) => event.minutesAgo > 2880 && !event.caseId && !demoSeqs.has(event.seq));
  // Deterministic shuffle.
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const ackNeeded = 34 - acknowledgements.length;
  pool.slice(0, ackNeeded).forEach((event) => acknowledge(event));
  pool.slice(ackNeeded, ackNeeded + 21).forEach((event) => {
    event.ackState = 'dismissed';
  });

  return { profile, events, acknowledgements };
}
