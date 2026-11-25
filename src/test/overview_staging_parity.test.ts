import test from 'node:test';
import assert from 'node:assert/strict';
import {
  stagingDevices,
  stagingAssets,
  stagingRiskZones,
  stagingAttentionEvents,
  stagingCaseSourceEvents,
  allOverviewEvents,
  stagingCases,
  getOverviewMetrics,
  CHIP_COUNT_MODE,
  HEARTBEAT_THRESHOLD_MINUTES,
} from '../data/overviewStagingFixtures.ts';
import { MOCK_EXTRAS_ENABLED } from '../data/mockExtras.ts';
import { resolveEntityData } from '../lib/selection.ts';
import { formatId } from '../lib/utils.ts';
import {
  formatOverviewPopupMYT,
  formatOverviewRelativeMYT,
} from '../lib/dateTime.ts';
import { OVERVIEW_Z_INDEX } from '../components/overview/overviewLayers.ts';
import {
  getOrCreateEventEvidence,
  dispatchEventEvidence,
  resetEventEvidenceStore,
} from '../stores/eventEvidenceStore.ts';

test('Overview V2: Z-Index layering order (Section 1.2)', () => {
  assert.ok(OVERVIEW_Z_INDEX.map < OVERVIEW_Z_INDEX.markers);
  assert.ok(OVERVIEW_Z_INDEX.markers < OVERVIEW_Z_INDEX.markerHoverTooltip);
  assert.ok(OVERVIEW_Z_INDEX.markerHoverTooltip < OVERVIEW_Z_INDEX.toolbarAndLegend);
  assert.ok(OVERVIEW_Z_INDEX.toolbarAndLegend < OVERVIEW_Z_INDEX.mapControlsPanel);
  assert.ok(OVERVIEW_Z_INDEX.mapControlsPanel < OVERVIEW_Z_INDEX.markerPopup);
  assert.ok(OVERVIEW_Z_INDEX.markerPopup < OVERVIEW_Z_INDEX.rightPanelsAndFloatingIcons);
  assert.ok(OVERVIEW_Z_INDEX.rightPanelsAndFloatingIcons < OVERVIEW_Z_INDEX.headerAndBars);
});

test('Overview V2: Legacy Kuching mock extras disabled by default (Section 8)', () => {
  assert.equal(MOCK_EXTRAS_ENABLED, false);
});

test('Overview Staging Parity: Metric Invariants (Checklist item 9)', () => {
  assert.equal(allOverviewEvents.length, 33);
  assert.equal(CHIP_COUNT_MODE, 'list');
  assert.equal(HEARTBEAT_THRESHOLD_MINUTES, 60);

  const metricsList = getOverviewMetrics('list');
  const metricsMap = getOverviewMetrics('map');

  // Bell badge: 33 = 30 events + 3 cases + 0 devices
  assert.equal(metricsList.bellBadgeCount, 33);
  assert.equal(
    metricsList.bellBadgeCount,
    metricsList.eventsInList + metricsList.openCasesCount + metricsList.attentionDevicesCount
  );

  // Assets badge: 60 = 8 RT + 50 FDC + 2 devices
  assert.equal(metricsList.totalAssetsBadgeCount, 60);
  assert.equal(
    metricsList.totalAssetsBadgeCount,
    metricsList.rtCount + metricsList.fdcCount + metricsList.devicesCount
  );

  // Chip counter modes
  assert.equal(metricsList.eventsChipCount, 30, 'List mode shows 30 events');
  assert.equal(metricsMap.eventsChipCount, 1, 'Map mode shows 1 event on marker');

  // Open cases & troubled devices
  assert.equal(metricsList.openCasesCount, 3);
  assert.equal(metricsList.attentionDevicesCount, 0);

  // Network infrastructure counts on right side: 58 Assets, 0 Cables, 2 Devices
  assert.equal(metricsList.assetsCount, 58);
  assert.equal(metricsList.cablesCount, 0);
  assert.equal(metricsList.devicesCount, 2);
  assert.equal(metricsList.onlineDevicesCount, 2);
});

test('Overview Staging Parity: 30 Attention Events Invariants', () => {
  assert.equal(stagingAttentionEvents.length, 30);

  stagingAttentionEvents.forEach((evt) => {
    assert.equal(evt.deviceId, 'DEV-001');
    assert.equal(evt.priority, 'Low');
    assert.equal(evt.severity, 'low');
    assert.equal(evt.hasLocation, true);
    assert.equal(evt.hasCase, false);
    assert.equal(evt.clipState, 'not_requested', 'Clip must not be requested automatically');
    assert.match(evt.id, /^EVT-\d{4}$/, 'ID must match EVT-0XXX 4-digit format');
  });

  // Verbatim truncated titles
  assert.equal(stagingAttentionEvents.find((e) => e.id === 'EVT-0390')?.title, 'Person on the grou');
  assert.equal(stagingAttentionEvents.find((e) => e.id === 'EVT-0389')?.title, 'People on the grou');
  assert.equal(stagingAttentionEvents.find((e) => e.id === 'EVT-0388')?.title, 'Two people on the');
  assert.equal(stagingAttentionEvents.find((e) => e.id === 'EVT-0387')?.title, 'Bird in a tree, peopl');

  const fillers = stagingAttentionEvents.filter((e) => e.sampleFiller);
  assert.equal(fillers.length, 22);
});

test('Overview Staging Parity: Case Source Events & 3 Cases Invariants', () => {
  assert.equal(stagingCaseSourceEvents.length, 3);
  assert.equal(stagingCaseSourceEvents.find((e) => e.id === 'EVT-0248')?.title, 'Kite drifting in view, not on the line');
  assert.equal(stagingCaseSourceEvents.find((e) => e.id === 'EVT-0247')?.title, 'Brief');
  assert.equal(stagingCaseSourceEvents.find((e) => e.id === 'EVT-0265')?.title, 'People wal');

  assert.equal(stagingCases.length, 3);
  const cas1 = stagingCases.find((c) => c.id === 'CAS-0001');
  assert.equal(cas1?.status, 'In progress');
  assert.equal(cas1?.assignee, 'Field Team');
  assert.equal(cas1?.sourceEventId, 'EVT-0248');

  const cas3 = stagingCases.find((c) => c.id === 'CAS-0003');
  assert.equal(cas3?.status, 'Open');
  assert.equal(cas3?.assignee, null);
});

test('Overview Staging Parity: Strictly 2 Devices (DEV-001 & GS6306423)', () => {
  assert.equal(stagingDevices.length, 2);

  const dev1 = stagingDevices.find((d) => d.id === 'DEV-001');
  assert.ok(dev1);
  assert.equal(dev1?.alias, 'KT-001');
  assert.equal(dev1?.connectivity, 'Online');
  assert.equal(dev1?.batteryPercent, 58);
  assert.equal(dev1?.eventCount, 149);
  assert.equal(dev1?.coordinates.lat, 2.923637);
  assert.equal(dev1?.coordinates.lng, 101.468205);

  const dev2 = stagingDevices.find((d) => d.id === 'GS6306423');
  assert.ok(dev2);
  assert.equal(dev2?.name, 'GS6306423');
  assert.equal(dev2?.alias, 'KT-002');
  assert.equal(dev2?.connectivity, 'Online');

  // Ensure legacy Kuching devices are excluded
  assert.equal(stagingDevices.find((d) => d.id === 'DEV-002'), undefined);
  assert.equal(stagingDevices.find((d) => d.id === 'DEV-003'), undefined);
  assert.equal(stagingDevices.find((d) => d.id === 'DEV-008'), undefined);
});

test('Overview Staging Parity: 58 Located Assets (8 RT + 50 FDC) with exact staging codes', () => {
  assert.equal(stagingAssets.length, 58);
  const rtList = stagingAssets.filter((a) => a.type === 'rt');
  const fdcList = stagingAssets.filter((a) => a.type === 'fdc');
  assert.equal(rtList.length, 8);
  assert.equal(fdcList.length, 50);

  // Verify exact RT codes including TPG_F999-0033 and underscore preservation
  assert.deepEqual(
    rtList.map((a) => a.code),
    ['TPG_F001', 'TPG_F002', 'TPG_F003', 'TPG_F004', 'TPG_F005', 'TPG_F006', 'TPG_F007', 'TPG_F999-0033']
  );
  assert.equal(formatId('TPG_F001'), 'TPG_F001');
  assert.equal(formatId('TPG_F999-0033'), 'TPG_F999-0033');
  assert.equal(formatId('TPG_C001'), 'TPG_C001');

  const f001 = rtList[0];
  assert.equal(f001.category, 'RT · Remote Terminal');
  assert.equal(f001.featureState, 'As-Built / In Service');
  assert.equal(f001.site, 'Teluk Panglima Garang');
  assert.equal(f001.hasLocation, true);

  const c001 = fdcList[0];
  assert.equal(c001.code, 'TPG_C001');
  assert.equal(c001.category, 'FDC · Fiber Distribution Cabinet');
  assert.equal(c001.featureState, 'Modification');
  assert.equal(c001.site, 'Teluk Panglima Garang');
  assert.equal(c001.hasLocation, true);

  // C003..C050 marked as sampleFiller
  assert.equal(fdcList.filter((a) => a.sampleFiller).length, 48);
  stagingAssets.forEach((a) => {
    assert.equal(a.code, a.name);
    assert.equal(a.hasLocation, true);
    assert.ok(a.coordinates.lat > 2.9 && a.coordinates.lat < 2.95);
    assert.ok(a.coordinates.lng > 101.4 && a.coordinates.lng < 101.5);
  });
});

test('Overview V2: 4 Risk Zone filler circles (1 high, 2 medium, 1 low)', () => {
  assert.equal(stagingRiskZones.length, 4);
  assert.equal(stagingRiskZones.filter((z) => z.level === 'high').length, 1);
  assert.equal(stagingRiskZones.filter((z) => z.level === 'medium').length, 2);
  assert.equal(stagingRiskZones.filter((z) => z.level === 'low').length, 1);
  stagingRiskZones.forEach((z) => assert.equal(z.sampleFiller, true));
});

test('Overview V2: Shared per-eventId evidence store syncs clip state without auto-request (Section 3)', () => {
  resetEventEvidenceStore();
  const initial = getOrCreateEventEvidence('EVT-0394');
  assert.equal(initial.status, 'not_requested', 'Clip must not be requested automatically');

  // Simulate requesting clip in Overview popup
  dispatchEventEvidence('EVT-0394', {
    type: 'REQUEST_CLIP',
    payload: {
      hasPermission: true,
      deviceIsOnline: true,
      requestedBy: 'Operator',
      requestedAt: new Date().toISOString(),
    },
  });

  // Reading from Event Detail immediately sees 'requested' without reload
  const synced = getOrCreateEventEvidence('EVT-0394');
  assert.equal(synced.status, 'requested');

  // Clean up timers
  resetEventEvidenceStore();
});

test('Overview Staging Parity: Absolute & Relative Time in Asia/Kuala_Lumpur', () => {
  const evt394 = stagingAttentionEvents.find((e) => e.id === 'EVT-0394');
  assert.equal(formatOverviewPopupMYT(evt394?.capturedAt), 'Nov 25, 2026, 2:49 PM MYT');

  const nowMYT = new Date('2026-11-25T15:15:00+08:00');
  assert.equal(formatOverviewRelativeMYT(new Date('2026-11-25T14:31:00+08:00'), nowMYT), '44 min ago');
  assert.equal(formatOverviewRelativeMYT(new Date('2026-11-25T12:00:00+08:00'), nowMYT), '3 h ago');
  assert.equal(formatOverviewRelativeMYT(new Date('2026-11-23T17:00:00+08:00'), nowMYT), '23 Nov');
});

test('Overview Staging Parity: Entity Resolver (resolveEntityData)', () => {
  const resolvedEvt = resolveEntityData('event', 'EVT-0394');
  assert.equal(resolvedEvt.id, 'EVT-0394');
  assert.equal(resolvedEvt.hasLocation, true);
  assert.equal(resolvedEvt.coordinates?.lat, 2.923637);

  const resolvedDev = resolveEntityData('device', 'GS6306423');
  assert.equal(resolvedDev.id, 'GS6306423');
  assert.equal(resolvedDev.hasLocation, true);

  const resolvedRt = resolveEntityData('asset', 'TPG_F001');
  assert.equal(resolvedRt.id, 'TPG_F001');
  assert.equal(resolvedRt.hasLocation, true);
  assert.equal(resolvedRt.data?.category, 'RT · Remote Terminal');
  assert.equal(resolvedRt.data?.featureState, 'As-Built / In Service');

  const resolvedFdc = resolveEntityData('asset', 'TPG_C001');
  assert.equal(resolvedFdc.id, 'TPG_C001');
  assert.equal(resolvedFdc.hasLocation, true);
  assert.equal(resolvedFdc.data?.featureState, 'Modification');
});
