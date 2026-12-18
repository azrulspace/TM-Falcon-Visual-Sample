/**
 * Event snapshot aligned to staging (17 Dec 2026): the 490 Animal and rodent events, EVT-1147 down
 * to EVT-0658, and the four events of camera GS6306385. Ages are stored in minutes before load time,
 * so "2 h ago" and the event days stay the same on every load.
 * Pure: no React, no storage. Reached by tests.
 */
import type { ManualEventRecord, ManualLevel } from '../features/manualEvents/types.ts';
import { THREAT_TAG_IDS } from '../features/threats/config.ts';
import { aiRecordOf, riskLevelOf } from './eventAiRules.ts';
import { aiAttributes, codeOf, mulberry32, SEED_VENDOR, uuidFrom, type SeedEvent, type SeedVendor } from './eventSeed.ts';

/** Newest and oldest sequence of the Animal and rodent snapshot. */
export const ANIMAL_SEQ_FIRST = 1147;
export const ANIMAL_SEQ_LAST = 658;
export const ANIMAL_EVENT_TOTAL = ANIMAL_SEQ_FIRST - ANIMAL_SEQ_LAST + 1;

/** Places on the map that the snapshot uses. */
export const SNAPSHOT_PLACES = {
  /** Camera DEV-001, Jalan Manggis. */
  jalanManggis: { lat: 2.923637, lng: 101.468205 },
  /** Jalan Koko at Jalan Manggis, also the place of camera GS6306385. */
  jalanKoko: { lat: 2.92378, lng: 101.45546 },
  jalanKokoCamera: { lat: 2.92366, lng: 101.45554 },
  jalanManggisWest: { lat: 2.92363, lng: 101.45642 },
  /** Camera GS6306423 (KT-002), Jalan Manggis. */
  jalanManggisKt002: { lat: 2.92365, lng: 101.45728 },
  nearJalanWaja: { lat: 2.91862, lng: 101.47212 },
} as const;

const DAY = 1440;
/** Minutes from the start of the day to the reference load time (2:05 pm), which the ages below use. */
const REFERENCE_MINUTES = 845;
/** The newest rows reach back to the morning, so an earlier load counts as 10 am. */
const EARLIEST_MINUTES = 600;
/**
 * How far the load time is from the reference, in minutes. Every event before today moves by this
 * much, so it keeps its calendar day and the event days of Hotspots stay the same all day.
 */
const dayShift = (now: Date) => Math.max(EARLIEST_MINUTES, Math.floor(now.getTime() / 60_000 + 480) % DAY) - REFERENCE_MINUTES;
const RANDOM_SEED = 20261217;

/**
 * The newest rows exactly as staging lists them: age in minutes, then the activity. The first rows
 * are more than 15 minutes apart, so they have no related events.
 */
const NEWEST: ReadonlyArray<readonly [number, string]> = [
  [121, 'Person on the ground'],
  [138, 'Person on the ground'],
  [155, 'Person on the ground'],
  [172, 'Person on the ground'],
  [189, 'Person on the ground'],
  [206, 'Person on the ground'],
  [223, 'Person on the ground'],
  [239, 'Person on the ground'],
  [255, 'Person on the ground'],
  [262, 'Person on the ground'],
  [269, 'Two people on the ground'],
  [275, 'People on the ground'],
  [283, 'Person on the ground'],
  [290, 'People on the ground, not on the power line or pole'],
  [297, 'Person on the ground'],
  [303, 'Person on the ground'],
  [309, 'People on the ground'],
  [315, 'Person on the ground'],
  [321, 'Person on the ground'],
  [327, 'Person on the ground'],
  [334, 'Person at the pole, more people on the ground'],
  [340, 'People on the ground'],
  [346, 'People on the ground'],
  [352, 'Person on the ground'],
  [357, 'Person on the ground'],
];

/** Camera events per calendar day, today first: ten event days, 485 events. */
const PER_DAY = [62, 58, 51, 47, 55, 49, 44, 41, 43, 35] as const;
/** The oldest day starts after the last contact of GS6306385, so its events keep lower ids. */
const OLDEST_DAY_LIMIT = 13_060;
/**
 * Camera rows with a capture time that staging shows on a page, by their place from the newest:
 * EVT-1059 (16 Dec, 10:33 am), EVT-0678 and EVT-0677 (8 Dec, 1:41 and 1:39 pm). The ids of two
 * rows of one minute keep their order, so EVT-0678 is the newer one.
 */
const PINNED_AGES: Readonly<Record<number, number>> = { 88: DAY + 212, 464: 9 * DAY + 24, 465: 9 * DAY + 26 };

/** Activities of the older rows, in the wording of the newest ones. */
const ACTIVITIES = [
  'Person on the ground',
  'Person on the ground',
  'Person on the ground',
  'People on the ground',
  'Person on the ground',
  'Two people on the ground',
  'Person on the ground',
  'People on the ground, not on the power line or pole',
  'Person on the ground',
  'Person at the pole, more people on the ground',
] as const;
const MEDIUM_ACTIVITIES = ['Person at the pole', 'Person at the pole, more people on the ground'] as const;

/** Camera rows rated Medium: ten in all, none of them among the newest. */
const isMedium = (index: number) => index % 47 === 33;

const DETECTION = 'KT-01-GQ7752681-Motion Detection';
const VENDOR: SeedVendor = {
  ...SEED_VENDOR,
  rule: `${DETECTION} · 2128133686288322560`,
  channel: 'KT-01-GQ7752681 · #4d91b46f37d5432d96fc7e01648a8e5d · camera',
};

/** The five events that operators recorded, with how long ago they happened and were recorded. */
const OPERATOR_EVENTS: ReadonlyArray<{
  happened: number;
  recorded: number;
  place: { lat: number; lng: number };
  level: ManualLevel;
  description: string;
  acknowledged: boolean;
}> = [
  { happened: 2 * DAY + 190, recorded: 2 * DAY + 150, place: SNAPSHOT_PLACES.jalanKoko, level: 'High', description: 'Monkey on the cable at the pole on Jalan Koko.', acknowledged: false },
  { happened: 2 * DAY + 330, recorded: 2 * DAY + 270, place: SNAPSHOT_PLACES.jalanManggisWest, level: 'Medium', description: 'Monkeys crossing the span on Jalan Manggis.', acknowledged: false },
  { happened: 10 * DAY + 200, recorded: 8 * DAY + 240, place: { lat: 2.92352, lng: 101.45544 }, level: 'Medium', description: 'Bite marks on the cable cover at the pole on Jalan Koko.', acknowledged: false },
  { happened: 9 * DAY - 520, recorded: 9 * DAY - 560, place: SNAPSHOT_PLACES.nearJalanWaja, level: 'High', description: 'Cable damaged by an animal close to Jalan Waja.', acknowledged: false },
  { happened: 18 * DAY + 240, recorded: 9 * DAY - 470, place: { lat: 2.92383, lng: 101.45549 }, level: 'Low', description: 'Squirrel seen on the pole on Jalan Koko.', acknowledged: true },
];

/** Places, from the newest, of the two camera events that an operator already acknowledged. */
const ACKNOWLEDGED_CAMERA_EVENTS: readonly number[] = [402, 455];

const isoAt = (now: Date, minutesAgo: number) => {
  const date = new Date(now.getTime() - minutesAgo * 60_000);
  date.setSeconds(0, 0);
  return date.toISOString();
};

/** Ages of the 485 camera events, newest first. */
function cameraAges(shift: number): number[] {
  const today = REFERENCE_MINUTES + shift;
  const ages = NEWEST.map(([age]) => age);
  PER_DAY.forEach((count, day) => {
    const start = day === 0 ? NEWEST[NEWEST.length - 1][0] + 10 : today + (day - 1) * DAY + 12;
    const end = day === PER_DAY.length - 1 ? OLDEST_DAY_LIMIT + shift : today + day * DAY - 12;
    const rows = day === 0 ? count - NEWEST.length : count;
    // Rows spread evenly between the ends of the day and any pinned row in it.
    const first = ages.length;
    const anchors: Array<[row: number, age: number]> = [
      [0, start],
      ...Object.entries(PINNED_AGES)
        .filter(([index]) => Number(index) > first && Number(index) < first + rows - 1)
        .map(([index, age]): [number, number] => [Number(index) - first, age + shift]),
      [rows - 1, end],
    ];
    for (let i = 0; i < rows; i++) {
      const next = Math.max(1, anchors.findIndex(([row]) => row >= i));
      const [[fromRow, from], [toRow, to]] = [anchors[next - 1], anchors[next]];
      ages.push(Math.round(from + ((i - fromRow) * (to - from)) / (toRow - fromRow)));
    }
  });
  return ages;
}

interface SnapshotCamera {
  id: string;
  status: SeedEvent['deviceStatus'];
  detection: string;
  vendor: SeedVendor;
  location: { lat: number; lng: number };
  threatId: SeedEvent['threatId'];
}

/** What staging shows on the page of EVT-1059, which the requests open. */
const EVENT_DETAILS: Readonly<Record<number, { receivedAfter: number; attributes: Record<string, string> }>> = {
  1059: {
    receivedAfter: 4,
    attributes: {
      'ai.summary': 'Low risk. A single person was seen walking on the ground, away from the line. Nothing was on the power cable or the pole, so the person does not threaten the line.',
      'ai.confidence': '0.91',
      'ai.probabilities': '{"High":0.01,"Medium":0.05,"Low":0.94}',
      'detector.counts': '{"person":1}',
      'detector.incidents': '1',
      'detector.watchVersion': '1797238220073',
      'detector.watchCategories': 'animal,person',
    },
  },
};

function cameraEvent(camera: SnapshotCamera, seq: number, minutesAgo: number, type: string, level: ManualLevel, now: Date, rand: () => number): SeedEvent {
  const captured = isoAt(now, minutesAgo);
  const details = EVENT_DETAILS[seq];
  const delay = 1 + Math.floor(rand() * 4);
  const received = new Date(new Date(captured).getTime() + (details?.receivedAfter ?? delay) * 60_000).toISOString();
  const attributes = { ...aiAttributes({ kind: 'done', level, summary: true }, type, rand), ...details?.attributes };
  return {
    uuid: uuidFrom(rand),
    code: codeOf(seq),
    seq,
    type,
    source: 'Edge service',
    detectionName: camera.detection,
    deviceId: camera.id,
    threatId: camera.threatId,
    deviceStatus: camera.status,
    asset: '',
    capturedAt: captured,
    receivedAt: received,
    ingestedAt: received,
    observedAt: null,
    minutesAgo,
    location: { ...camera.location },
    attributes,
    riskLevel: riskLevelOf(attributes),
    ai: aiRecordOf(attributes),
    vendor: camera.vendor,
    caseId: null,
    ackState: 'pending',
  };
}

export interface AnimalSnapshot {
  camera: SeedEvent[];
  manual: ManualEventRecord[];
  /** Codes of the events that are already acknowledged. */
  acknowledged: string[];
}

/** The Animal and rodent events at a load time. Same input, same output. */
export function buildAnimalSnapshot(now: Date): AnimalSnapshot {
  const rand = mulberry32(RANDOM_SEED);
  const shift = dayShift(now);
  const camera: SnapshotCamera = { id: 'DEV-001', status: 'online', detection: DETECTION, vendor: VENDOR, location: SNAPSHOT_PLACES.jalanManggis, threatId: 'animal' };
  const rows = [
    ...cameraAges(shift).map((age, index) => ({ recorded: age, index, operator: null as (typeof OPERATOR_EVENTS)[number] | null })),
    ...OPERATOR_EVENTS.map((operator) => ({ recorded: operator.recorded + shift, index: -1, operator: { ...operator, happened: operator.happened + shift, recorded: operator.recorded + shift } })),
  ].sort((a, b) => a.recorded - b.recorded);

  const snapshot: AnimalSnapshot = { camera: [], manual: [], acknowledged: [] };
  rows.forEach((row, position) => {
    const seq = ANIMAL_SEQ_FIRST - position;
    if (!row.operator) {
      const medium = isMedium(row.index);
      const type = PINNED_AGES[row.index] !== undefined ? 'Person on the ground' : NEWEST[row.index]?.[1] ?? (medium ? MEDIUM_ACTIVITIES[row.index % MEDIUM_ACTIVITIES.length] : ACTIVITIES[(row.index * 7) % ACTIVITIES.length]);
      if (ACKNOWLEDGED_CAMERA_EVENTS.includes(row.index)) snapshot.acknowledged.push(codeOf(seq));
      snapshot.camera.push(cameraEvent(camera, seq, row.recorded, type, medium ? 'Medium' : 'Low', now, rand));
      return;
    }
    const { operator } = row;
    if (operator.acknowledged) snapshot.acknowledged.push(codeOf(seq));
    snapshot.manual.push({
      id: codeOf(seq),
      uuid: uuidFrom(rand),
      seq,
      siteId: 'site-tpg',
      lat: operator.place.lat,
      lng: operator.place.lng,
      tagIds: [THREAT_TAG_IDS.animal],
      happenedAt: isoAt(now, operator.happened),
      reportedAt: isoAt(now, operator.recorded + 5),
      description: operator.description,
      level: operator.level,
      photo: null,
      video: null,
      createdBy: 'Operator (sample)',
      createdAt: isoAt(now, operator.recorded),
    });
  });
  return snapshot;
}

/** Last contact of the two offline cameras, in minutes before load time (8 Dec and 30 Nov). */
export const LAST_CONTACT_MINUTES = { GS6306385: 13_075, GS6306423: 24_240 } as const;

/** The four events camera GS6306385 captured before it went offline. */
export function buildSelangorCameraEvents(now: Date): SeedEvent[] {
  const rand = mulberry32(RANDOM_SEED + 1);
  const shift = dayShift(now);
  const detection = 'SEL-01-GS6306385-Motion Detection';
  const camera: SnapshotCamera = {
    id: 'GS6306385',
    status: 'offline',
    detection,
    vendor: { ...VENDOR, rule: `${detection} · 2120020133173924112`, channel: 'SEL-01 · #8f31d2c07b5e4a0c9ad64c1e2f70b913 · camera' },
    location: SNAPSHOT_PLACES.jalanKokoCamera,
    threatId: 'theft',
  };
  return [
    [638, 13_097, 'Person near a building, person on the ground'],
    [636, 13_146, 'Person on the ground'],
    [631, 13_220, 'People on the ground'],
    [627, 13_285, 'Person on the ground'],
  ].map(([seq, age, type]) => cameraEvent(camera, seq as number, (age as number) + shift, type as string, 'Low', now, rand));
}
