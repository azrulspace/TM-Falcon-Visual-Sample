/**
 * Where each UI row of the Sites connection rows stands. Update a row only when the screen
 * is built and checked in the browser.
 */
export const SITE_UI_INTEGRATIONS: Record<string, { status: 'PASS' | 'SKIPPED'; reason: string }> = {
  S4: { status: 'SKIPPED', reason: 'The tagged assets row arrives with phase 6.' },
  S5: { status: 'SKIPPED', reason: 'The tag popover sites arrive with phase 6.' },
  S6: { status: 'SKIPPED', reason: 'The Tag Management site filter arrives with phase 6.' },
  S7: { status: 'PASS', reason: 'The Settings group lists Sites first and Tag Management below it. Operator and Viewer see neither.' },
  S12: { status: 'PASS', reason: 'Loading, error with Retry and conflict states are shown on the list, forms and delete dialog.' },
};
