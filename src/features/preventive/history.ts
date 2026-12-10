/** Preventive action history and the installation schedule, from requests and work items. Pure. */
import type { InstallationRequest, WorkflowItem } from './types.ts';

export interface ActionEntry {
  key: string;
  at: string;
  by: string;
  action: string;
  note: string;
  recordId: string;
  recordType: 'request' | 'work';
  /** The cable span of a request, or the title of a work item. */
  subject: string;
}

/** Every step taken on requests and work items, newest first. */
export function actionHistory(requests: InstallationRequest[], workflow: WorkflowItem[]): ActionEntry[] {
  const entries = (recordId: string, recordType: ActionEntry['recordType'], subject: string, history: InstallationRequest['history']) =>
    history.map((entry, index) => ({ key: `${recordId}:${history.length - index}`, at: entry.at, by: entry.by, action: entry.action, note: entry.note ?? '', recordId, recordType, subject }));
  return [
    ...requests.flatMap((item) => entries(item.id, 'request', item.cableCode, item.history)),
    ...workflow.flatMap((item) => entries(item.id, 'work', item.title, item.history)),
  ].sort((a, b) => b.at.localeCompare(a.at));
}

/** Approved requests without a date, and scheduled installations by date. */
export function installationSchedule(requests: InstallationRequest[]) {
  return {
    waiting: requests.filter((item) => item.stage === 'Approved').sort((a, b) => (a.approvedAt ?? '').localeCompare(b.approvedAt ?? '')),
    scheduled: requests.filter((item) => item.stage === 'Scheduled').sort((a, b) => (a.scheduledFor ?? '').localeCompare(b.scheduledFor ?? '')),
  };
}
