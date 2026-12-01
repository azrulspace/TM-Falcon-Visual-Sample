/**
 * Where each UI row of the connection checks stands.
 * The connection checks read this list for rows that cannot be proved from data alone.
 * Update a row only when the screen is built and checked in the browser.
 */
export interface UiIntegration {
  status: 'PASS' | 'SKIPPED';
  reason: string;
}

export const UI_INTEGRATIONS: Record<string, UiIntegration> = {
  C8: { status: 'PASS', reason: 'The Events count opens the events dialog. View opens the event and View all opens the Event inbox with tags=<id>.' },
  C12: { status: 'PASS', reason: 'TagChip opens a popover with status, source, an events count that opens the events dialog and, for Admin and Operator, Open in Tag Management.' },
  C13: { status: 'PASS', reason: 'Prototype tools write through the adapter, and every page subscribes through hooks.' },
  C14: { status: 'PASS', reason: 'Saving, error with Retry and conflict with Reload states are shown in every tag dialog.' },
  C16: { status: 'PASS', reason: 'Global search lists tags and opens the events that use them.' },
  C17: { status: 'PASS', reason: 'The command palette lists Tag Management and Filter events by tag.' },
  C18: { status: 'PASS', reason: 'The Overview event popup, the case source event card and the pole Events tab show event tags with the shared chip.' },
  C19: { status: 'PASS', reason: 'The event history panel lists tag changes with the tag icon and a Tags filter, opened from the History link of the Tags card.' },
};
