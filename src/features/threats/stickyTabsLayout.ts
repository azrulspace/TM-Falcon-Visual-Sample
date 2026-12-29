/** Whether the section tabs, the page tabs and Needs action fit on one row once they fold (`StickyTabs`). */
export function tabsFitOneRow(viewportWidth: number): boolean {
  return viewportWidth >= 1280;
}

/** Height of the folded tabs, for anything else that sticks or scrolls into view under them (`--sticky-tabs`). */
export function stickyTabsHeight(isTablet: boolean, viewportWidth: number): string {
  if (tabsFitOneRow(viewportWidth)) return isTablet ? '3.5rem' : '3rem';
  return isTablet ? '7.875rem' : '6.625rem';
}
