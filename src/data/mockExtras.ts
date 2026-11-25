/**
 * Legacy Kuching & non-staging mock data quarantined behind `MOCK_EXTRAS_ENABLED`.
 * Default is strictly `false` so Overview achieves 100% data parity with staging
 * (Teluk Panglima Garang: 58 assets, 0 cables, 2 devices, no artificial clusters).
 */
export const MOCK_EXTRAS_ENABLED = false;

export const mockExtraKuchingCenter = {
  lat: 1.5535,
  lng: 110.3421,
  label: 'Kuching (Legacy Mock)',
};

export const mockExtraCables = [
  {
    id: 'CBL-KCH-07',
    type: 'Fibre Primary Trunk (24-Core SM)',
    lengthKm: 3.6,
    status: 'active',
    sla: 'Normal (99.98% SLA)',
  },
];

export const mockExtraDevices = [
  { id: 'DEV-002', status: 'online', site: 'Kuching (Legacy Mock)' },
  { id: 'DEV-003', status: 'stale', site: 'Kuching (Legacy Mock)' },
  { id: 'DEV-008', status: 'stale', site: 'Kuching (Legacy Mock)' },
];

export const mockExtraClusters = [
  { id: 'cluster1', count: 4, severity: 'high' },
  { id: 'cluster2', count: 7, severity: 'low' },
  { id: 'cluster3', count: 3, severity: 'medium' },
];

export const mockExtraWarnings = [
  { id: 'WARN-KCH-01', label: 'Legacy warning icon (outside staging data)' },
  { id: 'WARN-KCH-02', label: 'Legacy warning icon (outside staging data)' },
];
