import * as maplibregl from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';

let workerConfigured = false;

/**
 * Configures MapLibre GL v6's separate ESM worker URL explicitly via Vite's ?url
 * asset resolver so GeoJSON parsing, clustering, and symbol tile generation work
 * reliably in both Vite dev (.vite/deps) and production builds (dist/assets).
 */
export function ensureMapLibreWorker(): void {
  if (workerConfigured || typeof window === 'undefined') return;
  workerConfigured = true;
  if (typeof maplibregl.setWorkerUrl === 'function') {
    maplibregl.setWorkerUrl(maplibreWorkerUrl);
  }
}
