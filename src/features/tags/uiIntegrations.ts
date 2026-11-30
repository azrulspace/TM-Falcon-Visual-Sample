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
  C9: { status: 'SKIPPED', reason: 'The assets count opens the filtered Poles list with the same number of rows. The Event inbox filter arrives with Run 3.' },
  C15: { status: 'SKIPPED', reason: 'Global search tags arrive with Run 3.' },
  C16: { status: 'SKIPPED', reason: 'Command palette entries arrive with Run 3.' },
  C17: { status: 'PASS', reason: 'TagChip opens a popover with status, source, counts and, for Admin, Open in Tag Management.' },
  C18: { status: 'SKIPPED', reason: 'Overview event popup chips arrive with Run 3.' },
  C19: { status: 'SKIPPED', reason: 'Case detail source event chips arrive with Run 3.' },
  C20: { status: 'PASS', reason: 'The Asset Maps inspector shows the shared Tags card for point assets, and the Layers panel filters assets with the shared TagFilter.' },
  C21: { status: 'SKIPPED', reason: 'Pole Events tab chips arrive with Run 3.' },
  C22: { status: 'PASS', reason: 'Prototype tools write through the adapter, and every page subscribes through hooks.' },
  C23: { status: 'PASS', reason: 'Saving, error with Retry and conflict with Reload states are shown in every tag dialog.' },
  C25: { status: 'SKIPPED', reason: 'Event activity entries arrive with Run 3.' },
};
