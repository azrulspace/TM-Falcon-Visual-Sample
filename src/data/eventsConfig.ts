/**
 * Rule values for the Event inbox seed and AI fields (SCRUM 438, staging alignment).
 */
export type EventSeedProfile = 'demo' | 'staging';
export type EventConnectionState = 'Live' | 'Reconnecting' | 'Offline';

export const EVENTS_CFG = {
  /** The AI feature launched this many days before load time. Older events are never backfilled. */
  aiRolloutDays: 9,
  /** demo adds the events that prove the PRD scenarios; staging matches the staging numbers. */
  seedProfile: 'demo' as EventSeedProfile,
  randomSeed: 20261202,
  /** The older seed is this many days older than the staging snapshot on the loaded pages. */
  olderSeedDays: 10,
  simulatedLatencyMs: 150,
  /** Prototype tools overrides live in sessionStorage only. */
  profileStorageKey: 'falcon_events_seed_profile',
  connectionStorageKey: 'falcon_events_connection',
  connectionStates: ['Live', 'Reconnecting', 'Offline'] as readonly EventConnectionState[],
} as const;

/** The seed profile chosen in Prototype tools, or the configured default. */
export function readSeedProfile(): EventSeedProfile {
  try {
    if (typeof window !== 'undefined') {
      const stored = window.sessionStorage.getItem(EVENTS_CFG.profileStorageKey);
      if (stored === 'demo' || stored === 'staging') return stored;
    }
  } catch {
    // Storage can be blocked. The default applies.
  }
  return EVENTS_CFG.seedProfile;
}
