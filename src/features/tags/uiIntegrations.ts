/**
 * Where each UI row of the connection matrix (section 3.12) stands.
 * The connection checks read this list for rows that cannot be proved from data alone.
 * Update a row only when the screen is built and checked in the browser.
 */
export interface UiIntegration {
  status: 'PASS' | 'SKIPPED';
  reason: string;
}

export const UI_INTEGRATIONS: Record<string, UiIntegration> = {
  C9: { status: 'PASS', reason: 'Tag Management count links open the Asset tab and the Event inbox with tags=<id>, with the same number of rows.' },
  C15: { status: 'PASS', reason: 'Global search lists tags and opens the assets or events that use them.' },
  C16: { status: 'PASS', reason: 'The command palette lists Tag Management (Admin) and Filter events by tag.' },
  C17: { status: 'PASS', reason: 'TagChip opens a popover with status, source, counts and, for Admin, Open in Tag Management.' },
  C18: { status: 'PASS', reason: 'The Overview event popup shows the event tags with the shared chip.' },
  C19: { status: 'PASS', reason: 'Case detail source event card shows the source event tags.' },
  C20: { status: 'PASS', reason: 'The Asset Maps inspector shows the shared Tags card for point assets, and the Layers panel filters assets with the shared TagFilter.' },
  C21: { status: 'PASS', reason: 'The pole Events tab shows event tag chips.' },
  C22: { status: 'PASS', reason: 'Prototype tools write through the adapter, and every page subscribes through hooks.' },
  C23: { status: 'PASS', reason: 'Saving, error with Retry and conflict with Reload states are shown in every tag dialog.' },
  C25: { status: 'PASS', reason: 'The event history panel lists tag changes with the tag icon and a Tags filter, opened from the History link of the Tags card.' },
  C26: { status: 'PASS', reason: 'The asset picker, bulk picker, Asset tab filter and Asset Maps filter ask for asset tags only.' },
  C27: { status: 'PASS', reason: 'The event picker and the Event inbox filter ask for event tags only.' },
};
