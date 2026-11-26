import type { EventDetailDTO } from '../../types/eventDetail.ts';
import type { FalconEvent } from '../events.ts';

/**
 * Canonical staging fixture transcribed verbatim from falcon.krenovator.io
 * Event Detail screenshot for EVT-0440 (Site: Teluk Panglima Garang).
 *
 * Every dotted key (`ai.*` and `detector.*`) and every vendor field observed in
 * staging is preserved verbatim in `rawJson`.
 *
 * Known staging observation (reported in Section 9 #10):
 * - Camera burned-in overlay reads `11-26-2026 Thu 15:58:21` while staging
 *   `Captured` is `Nov 26, 2026, 2:58 PM` (1-hour camera clock offset vs MYT).
 */
export const EVT_0440_STAGING_RAW_PAYLOAD: Record<string, unknown> = {
  vendorCode: '10002',
  rule: 'KT-001-Motion Detection',
  ruleId: '2120020133173923840',
  category: 'alarmCategoryVideo',
  subCategory: 'alarmSubCategoryCamera',
  vendorPriority: '1',
  vendorPriorityColor: '#F40B0B',
  state: 1,
  channel: 'KT-001',
  channelId: '#55cca1eb95304165a62cf8c40be7e82d',
  channelType: 'camera',
  'ai.model': 'openai/gpt-6-luna-decisions-20261006',
  'ai.status': 'done',
  'ai.summary':
    'Low risk. People were seen moving on the ground in the scene, not on the cables or the pole. Nothing here poses a danger to the power line.',
  'ai.criteria': 3,
  'ai.riskLevel': 'Low',
  'ai.confidence': 0.91,
  'ai.summaryModel': 'anthropic/claude-haiku-5.5',
  'ai.probabilities': '{"High":0.01,"Medium":0.05,"Low":0.94}',
  'detector.counts': '{"person":3}',
  'detector.status': 'done',
  'detector.labels': 'person',
  'detector.detected': true,
  'detector.incidents': 1,
  'detector.watchVersion': '1795423816271',
  'detector.schemaVersion': 9,
  'detector.watchCategories': 'animal,person',
};

export const EVT_0440_FIXTURE: EventDetailDTO = {
  id: 'EVT-0440',
  type: 'People on the ground near power line',
  source: 'Edge-service',
  priority: 'Low',
  state: 'New',
  status: 'New',
  device: 'DEV-001',
  deviceStatus: 'online',
  asset: null,
  assetType: null,
  poles: null,
  caseId: null,
  captured: '2026-11-26T14:58:00+08:00',
  receivedAt: '2026-11-26T15:01:00+08:00',
  ingestedAt: '2026-11-26T15:01:00+08:00',
  detection: 'KT-001-Motion Detection',
  ruleCode: 'KT-001-Motion Detection',
  vendorCode: '10002',
  observed: null,
  assignee: null,
  acknowledgedAt: null,
  reviewedAt: null,
  snapshots: ['/evt-0440-kt001.jpg'],
  rawJson: { ...EVT_0440_STAGING_RAW_PAYLOAD },
  timeline: [
    {
      id: 't1-EVT-0440',
      icon: 'received',
      text: 'Event ingested from Edge-service (DEV-001)',
      actor: 'Edge-service',
      time: '2026-11-26T15:01:00+08:00',
    },
    {
      id: 't2-EVT-0440',
      icon: 'classified',
      text: 'AI risk assessment completed: Low (91% confidence)',
      actor: 'openai/gpt-6-luna-decisions-20261006',
      time: '2026-11-26T15:01:12+08:00',
    },
  ],
  location: {
    lat: 2.923637,
    lng: 101.468205,
    label: 'Jalan Manggis, Teluk Panglima Garang',
    coordinatesText: '2.923637, 101.468205',
  },
  detectionBox: null,
};

/**
 * Additional staging-shaped fixtures for explicit state testing
 * (Pending AI, Failed AI, No AI assessment).
 */
export const EVT_0441_PENDING_AI_FIXTURE: EventDetailDTO = {
  ...EVT_0440_FIXTURE,
  id: 'EVT-0441',
  captured: '2026-11-26T15:05:00+08:00',
  receivedAt: '2026-11-26T15:06:00+08:00',
  ingestedAt: '2026-11-26T15:06:00+08:00',
  rawJson: {
    vendorCode: '10002',
    rule: 'KT-001-Motion Detection',
    ruleId: '2120020133173923841',
    category: 'alarmCategoryVideo',
    subCategory: 'alarmSubCategoryCamera',
    vendorPriority: '1',
    vendorPriorityColor: '#F40B0B',
    state: 1,
    channel: 'KT-001',
    channelId: '#55cca1eb95304165a62cf8c40be7e82d',
    channelType: 'camera',
    'ai.status': 'pending',
    'detector.detected': true,
    'detector.counts': '{"person":1}',
    'detector.labels': 'person',
    'detector.incidents': 1,
    'detector.status': 'done',
    'detector.watchCategories': 'animal,person',
  },
};

export const EVT_0442_FAILED_AI_FIXTURE: EventDetailDTO = {
  ...EVT_0440_FIXTURE,
  id: 'EVT-0442',
  captured: '2026-11-26T14:40:00+08:00',
  receivedAt: '2026-11-26T14:42:00+08:00',
  ingestedAt: '2026-11-26T14:42:00+08:00',
  rawJson: {
    vendorCode: '10002',
    rule: 'KT-001-Motion Detection',
    ruleId: '2120020133173923842',
    category: 'alarmCategoryVideo',
    subCategory: 'alarmSubCategoryCamera',
    vendorPriority: '1',
    vendorPriorityColor: '#F40B0B',
    state: 1,
    channel: 'KT-001',
    channelId: '#55cca1eb95304165a62cf8c40be7e82d',
    channelType: 'camera',
    'ai.status': 'failed',
    'ai.errorReason': 'Risk model timed out before returning a decision.',
    'detector.detected': true,
    'detector.counts': '{"person":2}',
    'detector.labels': 'person',
    'detector.incidents': 1,
    'detector.status': 'done',
    'detector.watchCategories': 'animal,person',
  },
};

export const EVT_0443_NO_AI_FIXTURE: EventDetailDTO = {
  ...EVT_0440_FIXTURE,
  id: 'EVT-0443',
  captured: '2026-11-26T14:20:00+08:00',
  receivedAt: '2026-11-26T14:22:00+08:00',
  ingestedAt: '2026-11-26T14:22:00+08:00',
  rawJson: {
    vendorCode: '10002',
    rule: 'KT-001-Motion Detection',
    ruleId: '2120020133173923843',
    category: 'alarmCategoryVideo',
    subCategory: 'alarmSubCategoryCamera',
    vendorPriority: '1',
    vendorPriorityColor: '#F40B0B',
    state: 1,
    channel: 'KT-001',
    channelId: '#55cca1eb95304165a62cf8c40be7e82d',
    channelType: 'camera',
  },
};

export const STAGING_DETAIL_FIXTURES: Record<string, EventDetailDTO> = {
  'evt-0440': EVT_0440_FIXTURE,
  'evt-0441': EVT_0441_PENDING_AI_FIXTURE,
  'evt-0442': EVT_0442_FAILED_AI_FIXTURE,
  'evt-0443': EVT_0443_NO_AI_FIXTURE,
};

/**
 * Runtime inbox entry for EVT-0440 so operators can navigate directly from
 * the Event inbox to /events/EVT-0440 and see risk adjustments reflected.
 */
export const STAGING_EVT_0440_FALCON_EVENT: FalconEvent = {
  id: 'EVT-0440',
  captured: '2026-11-26T14:58:00+08:00',
  receivedAt: '2026-11-26T15:01:00+08:00',
  type: 'People on the ground near power line',
  device: 'DEV-001',
  deviceStatus: 'online',
  asset: '',
  priority: 'Low',
  state: 'New',
  status: 'New',
  caseId: null,
  source: 'Edge service',
  site: 'Teluk Panglima Garang',
  ruleCode: 'KT-001-Motion Detection',
  vendorCode: '10002',
  observed: 'Not supplied',
  detection: 'KT-001-Motion Detection',
  assignee: null,
  slaMinutes: 240,
  unacknowledgedDuration: '2m',
  overSla: false,
  snapshots: ['/evt-0440-kt001.jpg'],
  rawJson: { ...EVT_0440_STAGING_RAW_PAYLOAD },
  timeline: EVT_0440_FIXTURE.timeline || [],
  location: {
    lat: 2.923637,
    lng: 101.468205,
    coordinatesText: '2.923637, 101.468205',
  },
};
