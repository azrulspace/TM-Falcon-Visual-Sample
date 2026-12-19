/**
 * Single shared source label map used by Events list, gallery, and Event detail.
 * Normalizes raw stored API strings (e.g. "Edge-service", "edge_service")
 * into consistent sentence-case display labels ("Edge service").
 */
const SOURCE_LABEL_MAP: Record<string, string> = {
  'edge-service': 'Edge service',
  'edge_service': 'Edge service',
  'edge service': 'Edge service',
  manual: 'Manual',
  'field report': 'Field report',
  field_report: 'Field report',
  'partner-feed': 'Partner feed',
  'partner_feed': 'Partner feed',
  'partner feed': 'Partner feed',
  simulation: 'Simulation',
};

export function formatEventSourceLabel(raw: string | null | undefined): string {
  if (!raw || !raw.trim()) return 'Edge service';
  const normalized = raw.trim().toLowerCase();
  if (SOURCE_LABEL_MAP[normalized]) {
    return SOURCE_LABEL_MAP[normalized];
  }
  const cleaned = raw.trim().replace(/[-_]+/g, ' ');
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1).toLowerCase();
}
