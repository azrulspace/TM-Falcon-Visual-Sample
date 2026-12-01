/**
 * Where each UI row of the Sites connection rows stands. Update a row only when the screen
 * is built and checked in the browser.
 */
export const SITE_UI_INTEGRATIONS: Record<string, { status: 'PASS' | 'SKIPPED'; reason: string }> = {
  S4: { status: 'PASS', reason: 'The edit page shows Tagged events and links to the Event inbox filtered by site and any tag.' },
  S5: { status: 'PASS', reason: 'The tag popover shows Used in with each site and its count.' },
  S6: { status: 'PASS', reason: 'Tag Management has a Site filter for tags used on that site.' },
  S7: { status: 'PASS', reason: 'The Settings group lists Sites first and Tag Management below it. Operator sees Tag Management only, Viewer sees neither.' },
  S12: { status: 'PASS', reason: 'Loading, error with Retry and conflict states are shown on the list, forms and delete dialog.' },
};
