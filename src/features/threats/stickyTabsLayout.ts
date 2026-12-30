/**
 * Height of the fixed tabs of Animal and rodent (`StickyTabs`), for anything else that sticks or scrolls into view
 * under them (`--sticky-tabs`): the section row, and under it the page row with 16 px above and below.
 */
export function stickyTabsHeight(isTablet: boolean, hasPageTabs: boolean): string {
  if (!hasPageTabs) return isTablet ? '3.5rem' : '3rem';
  return isTablet ? '8.6875rem' : '7.4375rem';
}
