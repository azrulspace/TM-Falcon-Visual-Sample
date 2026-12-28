import { useCallback, useSyncExternalStore } from 'react';
import { getServerNow } from '@/lib/dateTime';
import type { BlockedReason } from './blocked';
import { createDraftStore } from './drafts';
import type { Evidence } from './EvidenceCapture';
import type { PickedPlace } from './LocationPicker';
import type { InspectionItemInput } from './types';

/** The drafts of this browser. */
export const draftStore = createDraftStore(() => window.localStorage);

export interface InstallDraft {
  startedAt: string;
  before: string | null;
  after: string | null;
  span: { id: string; lat: number; lng: number } | null;
  rollers: number | null;
  length: string;
}

export const emptyInstall = (): InstallDraft => ({ startedAt: getServerNow().toISOString(), before: null, after: null, span: null, rollers: 1, length: '' });

export interface InspectDraft {
  startedAt: string;
  items: InspectionItemInput[];
}

export interface BlockedDraft {
  reason: BlockedReason | null;
  note: string;
  photo: string | null;
}

export const EMPTY_BLOCKED: BlockedDraft = { reason: null, note: '', photo: null };

export interface ReportDraft {
  evidence: Evidence;
  place: PickedPlace | null;
  threatId: string | null;
  level: string | null;
  note: string;
}

export const EMPTY_REPORT: ReportDraft = { evidence: { photo: null, video: null }, place: null, threatId: null, level: null, note: '' };

/** One draft: its value, a way to change part of it, and a way to forget it. `initial` must keep its identity or be cheap to rebuild. */
export function useDraft<T extends object>(key: string, initial: () => T) {
  const draft = useSyncExternalStore(draftStore.subscribe, () => draftStore.read<T>(key));
  const patch = useCallback(
    (change: Partial<T>) => draftStore.write(key, { ...(draftStore.read<T>(key)?.value ?? initial()), ...change }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  );
  const clear = useCallback(() => draftStore.clear(key), [key]);
  return { draft: draft?.value ?? initial(), started: Boolean(draft), kept: draft?.kept ?? true, patch, clear };
}
