/**
 * The outside data the workspace leans on besides TM's tickets. Each one is connected, sample data
 * (this prototype), or missing. A missing source turns off what needs it, and the page says why:
 * the fault rate needs asset coverage, and every rain view and finding needs weather. Pure.
 */
export type SourceState = 'connected' | 'sample' | 'missing';

export interface DataSources {
  /** In-service elements per exchange over time: the asset-hours of the fault rate. */
  coverage: SourceState;
  /** Rain at each asset by day (CHIRPS v3). There is no hourly rainfall, so rain is matched by day. */
  weather: SourceState;
}

/** Today: both are sample data. Set a source to 'missing' to see the page without it. */
export const DATA_SOURCES: DataSources = { coverage: 'sample', weather: 'sample' };

export const SOURCE_MISSING = {
  coverage: 'Fault rate is not available yet: asset coverage (in-service elements per exchange) is not connected.',
  weather: 'Rain is not available yet: weather at each asset is not connected.',
} as const;
