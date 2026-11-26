import type {
  AiRiskAssessment,
  AiRiskProbabilities,
  AiRiskStatus,
  DetectorResult,
  EventDetailDTO,
  EventDetailViewModel,
  RiskLevel,
} from '../types/eventDetail.ts';
import {
  parseDate,
  formatEventDate,
  formatRelativeTime,
  getServerNow,
} from '../lib/dateTime.ts';
import { computeEventSla } from '../config/slaPolicy.ts';
import { formatId } from '../lib/utils.ts';
import { devices } from '../data/devices.ts';
import { stagingDevices } from '../data/overviewStagingFixtures.ts';

function normalizeRiskLevel(value: unknown): RiskLevel | null {
  if (typeof value !== 'string') return null;
  const v = value.trim().toLowerCase();
  if (v === 'low') return 'Low';
  if (v === 'medium') return 'Medium';
  if (v === 'high') return 'High';
  return null;
}

function normalizeProbabilities(value: unknown): AiRiskProbabilities | null {
  let obj: Record<string, unknown> | null = null;
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      if (parsed && typeof parsed === 'object') {
        obj = parsed as Record<string, unknown>;
      }
    } catch {
      return null;
    }
  } else if (value && typeof value === 'object') {
    obj = value as Record<string, unknown>;
  }
  if (!obj) return null;

  const low = Number(obj.Low ?? obj.low);
  const medium = Number(obj.Medium ?? obj.medium);
  const high = Number(obj.High ?? obj.high);

  if (Number.isNaN(low) || Number.isNaN(medium) || Number.isNaN(high)) {
    return null;
  }

  return { Low: low, Medium: medium, High: high };
}

function normalizeConfidence(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  if (Number.isNaN(num)) return null;
  return num > 1 ? Math.min(1, num / 100) : Math.max(0, Math.min(1, num));
}

function parseAiRiskFromPayload(
  raw: Record<string, unknown>,
  explicit?: AiRiskAssessment | null
): AiRiskAssessment | null {
  if (explicit) return explicit;

  const aiKeys = Object.keys(raw).filter((k) => k.startsWith('ai.'));
  if (aiKeys.length === 0) return null;

  const rawStatus = typeof raw['ai.status'] === 'string' ? raw['ai.status'].toLowerCase().trim() : '';
  let status: AiRiskStatus = 'done';
  if (rawStatus === 'pending' || rawStatus === 'queued' || rawStatus === 'running' || rawStatus === 'in_progress') {
    status = 'pending';
  } else if (rawStatus === 'failed' || rawStatus === 'error') {
    status = 'failed';
  }

  const riskLevel = normalizeRiskLevel(raw['ai.riskLevel']);
  const summary = typeof raw['ai.summary'] === 'string' && raw['ai.summary'].trim().length > 0
    ? raw['ai.summary']
    : null;
  const probabilities = normalizeProbabilities(raw['ai.probabilities']);
  const confidence = normalizeConfidence(raw['ai.confidence']);
  const model = typeof raw['ai.model'] === 'string' ? raw['ai.model'] : null;
  const summaryModel = typeof raw['ai.summaryModel'] === 'string' ? raw['ai.summaryModel'] : null;
  const criteria =
    raw['ai.criteria'] !== undefined && raw['ai.criteria'] !== null
      ? (typeof raw['ai.criteria'] === 'number' || typeof raw['ai.criteria'] === 'string'
          ? raw['ai.criteria']
          : String(raw['ai.criteria']))
      : null;
  const analyzedAt = typeof raw['ai.analyzedAt'] === 'string' ? raw['ai.analyzedAt'] : null;
  const errorReason = typeof raw['ai.errorReason'] === 'string' ? raw['ai.errorReason'] : null;

  return {
    status,
    riskLevel,
    summary,
    probabilities,
    confidence,
    model,
    summaryModel,
    criteria,
    analyzedAt,
    errorReason,
  };
}

function parseDetectorResultFromPayload(
  raw: Record<string, unknown>,
  explicit?: DetectorResult | null
): DetectorResult | null {
  if (explicit) return explicit;

  const detectorKeys = Object.keys(raw).filter((k) => k.startsWith('detector.'));
  if (detectorKeys.length === 0) return null;

  let detected: boolean | null = null;
  if (typeof raw['detector.detected'] === 'boolean') {
    detected = raw['detector.detected'];
  } else if (typeof raw['detector.detected'] === 'string') {
    const v = raw['detector.detected'].toLowerCase().trim();
    if (v === 'true') detected = true;
    else if (v === 'false') detected = false;
  }

  let counts: Record<string, number> | null = null;
  const rawCounts = raw['detector.counts'];
  if (typeof rawCounts === 'string') {
    try {
      const parsed = JSON.parse(rawCounts);
      if (parsed && typeof parsed === 'object') {
        const entries = Object.entries(parsed as Record<string, unknown>)
          .map(([k, v]) => [k, Number(v)] as const)
          .filter(([, n]) => !Number.isNaN(n));
        if (entries.length > 0) {
          counts = Object.fromEntries(entries);
        }
      }
    } catch {
      counts = null;
    }
  } else if (rawCounts && typeof rawCounts === 'object') {
    const entries = Object.entries(rawCounts as Record<string, unknown>)
      .map(([k, v]) => [k, Number(v)] as const)
      .filter(([, n]) => !Number.isNaN(n));
    if (entries.length > 0) {
      counts = Object.fromEntries(entries);
    }
  }

  const parseCsvList = (val: unknown): string[] => {
    if (Array.isArray(val)) {
      return val.map((v) => String(v).trim()).filter(Boolean);
    }
    if (typeof val === 'string') {
      return val
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    }
    return [];
  };

  const labels = parseCsvList(raw['detector.labels']);
  const watchCategories = parseCsvList(raw['detector.watchCategories']);

  const incidentsRaw = raw['detector.incidents'];
  const incidents =
    incidentsRaw !== undefined && incidentsRaw !== null && !Number.isNaN(Number(incidentsRaw))
      ? Number(incidentsRaw)
      : null;

  const status = typeof raw['detector.status'] === 'string' ? raw['detector.status'] : null;
  const watchVersion =
    raw['detector.watchVersion'] !== undefined && raw['detector.watchVersion'] !== null
      ? String(raw['detector.watchVersion'])
      : null;
  const schemaVersion =
    raw['detector.schemaVersion'] !== undefined && raw['detector.schemaVersion'] !== null
      ? (typeof raw['detector.schemaVersion'] === 'number' || typeof raw['detector.schemaVersion'] === 'string'
          ? raw['detector.schemaVersion']
          : String(raw['detector.schemaVersion']))
      : null;

  return {
    detected,
    counts,
    labels,
    incidents,
    status,
    watchCategories,
    watchVersion,
    schemaVersion,
  };
}

function asNonEmptyString(val: unknown): string | null {
  if (val === null || val === undefined) return null;
  const str = String(val).trim();
  return str.length > 0 ? str : null;
}

/**
 * Transforms an API DTO into a truthful, strictly-typed EventDetailViewModel.
 * Adheres to principle: No fabricated data. Missing values are null.
 */
export function adaptEventDetailDtoToViewModel(
  dto: EventDetailDTO,
  options?: { now?: Date | string | null; isMock?: boolean }
): EventDetailViewModel {
  const now = options?.now ? (parseDate(options.now) ?? getServerNow()) : getServerNow();
  const capturedAt = parseDate(dto.captured);
  const receivedAt = dto.receivedAt ? parseDate(dto.receivedAt) : null;
  const ingestedAt = dto.ingestedAt ? parseDate(dto.ingestedAt) : receivedAt;

  // Resolve source device from stagingDevices first, then legacy devices dataset
  const stagingDevice = dto.device
    ? stagingDevices.find(
        (d) => d.id.toLowerCase() === dto.device?.toLowerCase() || d.rawId.toLowerCase() === dto.device?.toLowerCase()
      )
    : null;

  const deviceRecord = dto.device
    ? devices.find((d) => d.id === dto.device || d.id === dto.device?.replace('-', '_'))
    : null;

  const lat =
    dto.location?.lat ??
    stagingDevice?.coordinates.lat ??
    (deviceRecord ? parseFloat(deviceRecord.location.split(',')[0].trim()) : null);
  const lng =
    dto.location?.lng ??
    stagingDevice?.coordinates.lng ??
    (deviceRecord ? parseFloat(deviceRecord.location.split(',')[1].trim()) : null);

  const status = dto.status || dto.state || 'New';
  const isReviewed = status === 'Reviewed' || status === 'Acknowledged' || Boolean(dto.reviewedAt || dto.acknowledgedAt);

  // SLA Calculation
  const sla = computeEventSla({
    priority: dto.priority,
    state: status === 'Reviewed' ? 'Acknowledged' : status,
    capturedAt: dto.captured,
    acknowledgedAt: dto.acknowledgedAt ?? dto.reviewedAt,
    now,
  });

  // Evidence snapshot normalization
  const snapshots = Array.isArray(dto.snapshots) && dto.snapshots.length > 0 ? dto.snapshots : [];
  const primarySnapshot = snapshots[0] ?? '';

  // Download filename: e.g. EVT-0440_20261126_1458.jpg
  let dateStamp = 'capture';
  if (capturedAt) {
    const y = capturedAt.getFullYear();
    const m = (capturedAt.getMonth() + 1).toString().padStart(2, '0');
    const d = capturedAt.getDate().toString().padStart(2, '0');
    const hh = capturedAt.getHours().toString().padStart(2, '0');
    const mm = capturedAt.getMinutes().toString().padStart(2, '0');
    dateStamp = `${y}${m}${d}_${hh}${mm}`;
  }
  const downloadFilename = `${formatId(dto.id)}_${dateStamp}.jpg`;

  // Raw vendor payload (verbatim, zero fabricated fallback values)
  const raw: Record<string, unknown> = (dto.rawJson as Record<string, unknown>) || {};
  const aiRisk = parseAiRiskFromPayload(raw, dto.aiRisk);
  const detectorResult = parseDetectorResultFromPayload(raw, dto.detectorResult);

  const vendorData = {
    vendorCode: asNonEmptyString(raw.vendorCode ?? dto.vendorCode),
    rule: asNonEmptyString(raw.rule ?? dto.detection),
    ruleId: asNonEmptyString(raw.ruleId),
    category: asNonEmptyString(raw.category),
    subCategory: asNonEmptyString(raw.subCategory),
    vendorPriority: asNonEmptyString(raw.vendorPriority),
    vendorPriorityColor: asNonEmptyString(raw.vendorPriorityColor),
    state: raw.state !== undefined && raw.state !== null ? String(raw.state) : null,
    channel: asNonEmptyString(raw.channel),
    channelId: asNonEmptyString(raw.channelId),
    channelType: asNonEmptyString(raw.channelType),
    rawJson: raw,
    rawPayload: { ...raw },
  };

  const hasMultipleFrames = snapshots.length > 1;
  const hasDetectionBox = Boolean(dto.detectionBox && dto.detectionBox.width > 0);
  const hasCoordinates = Boolean(lat !== null && lng !== null && !Number.isNaN(lat) && !Number.isNaN(lng));

  const cleanAsset = asNonEmptyString(dto.asset);

  const resolvedDeviceStatus: 'online' | 'offline' | 'stale' =
    dto.deviceStatus ||
    stagingDevice?.status ||
    (deviceRecord?.status as 'online' | 'offline' | 'stale' | undefined) ||
    'offline';

  return {
    id: dto.id,
    formattedId: formatId(dto.id),
    type: dto.type,
    source: dto.source || 'Edge-service',
    priority: dto.priority,
    status,
    isReviewed,
    caseId: dto.caseId || null,
    assignee: dto.assignee || null,
    captured: dto.captured,
    device: dto.device,
    asset: cleanAsset,

    capturedAt,
    capturedDisplay: formatEventDate(dto.captured),
    capturedRelative: formatRelativeTime(dto.captured, now),
    receivedAt,
    receivedDisplay: receivedAt ? formatEventDate(receivedAt) : null,
    ingestedAt,
    ingestedDisplay: ingestedAt ? formatEventDate(ingestedAt) : null,
    ingestedRelative: ingestedAt ? formatRelativeTime(ingestedAt, now) : null,

    detectionRule: asNonEmptyString(dto.detection ?? dto.ruleCode ?? raw.rule),
    observed: asNonEmptyString(dto.observed) || 'Not supplied',
    policyNote: 'A detection is not proof of damage.',

    aiRisk,
    detectorResult,

    locationLabel: asNonEmptyString(dto.location?.label) || (stagingDevice?.site ?? deviceRecord?.site ?? null),
    locationCoords: hasCoordinates && lat !== null && lng !== null ? { lat, lng } : null,

    sourceDevice: dto.device
      ? {
          id: dto.device,
          name: dto.device,
          status: resolvedDeviceStatus,
          lat,
          lng,
          site: stagingDevice?.site ?? deviceRecord?.site,
        }
      : null,

    affectedAsset: cleanAsset
      ? {
          id: cleanAsset,
          name: cleanAsset,
          type: dto.assetType || 'Asset',
          connectingAssets: dto.poles ?? null,
          lat,
          lng,
        }
      : null,

    evidence: {
      snapshots,
      primarySnapshot,
      cameraChannel: vendorData.channel,
      detectionRule: vendorData.rule,
      detectionRegion: dto.detectionBox
        ? {
            x: dto.detectionBox.x,
            y: dto.detectionBox.y,
            width: dto.detectionBox.width,
            height: dto.detectionBox.height,
          }
        : null,
      confidence: dto.detectionBox?.confidence ?? null,
      downloadFilename,
    },

    vendorData,

    sla,

    timeline: Array.isArray(dto.timeline) ? dto.timeline : [],

    capabilities: {
      hasMultipleFrames,
      hasDetectionBox,
      hasCoordinates,
      hasVendorData: Object.keys(raw).length > 0,
      hasAiRisk: aiRisk !== null,
      hasDetectorResult: detectorResult !== null,
      canAcknowledge: status === 'New',
      canReview: status === 'New',
      canCreateCase: !dto.caseId,
      canAssign: true,
      canDismiss: status === 'New' || status === 'Acknowledged' || status === 'Reviewed',
      canExport: false, // Explicit: export endpoint does not exist yet
    },

    isMock: options?.isMock ?? false,
  };
}
