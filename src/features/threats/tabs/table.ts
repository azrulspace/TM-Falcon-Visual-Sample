/** Shared classes of the threat tables: a tinted head row in sentence case, calm rows that light up on hover. */
export const TH = 'h-10 px-4 text-left align-middle text-xs font-medium text-muted-foreground whitespace-nowrap';
export const TD = 'px-4 py-2.5 align-middle whitespace-nowrap';
export const ROW = 'group h-12 cursor-pointer transition-colors hover:bg-muted';
export const ROW_STATIC = 'group h-12 transition-colors hover:bg-muted';
/** The action column stays in view when the table scrolls sideways; its line shows only while other columns pass under it (`TableScroll`). */
export const PINNED = "sticky right-0 z-[1] before:absolute before:inset-y-0 before:left-0 before:w-px group-data-under/scroll:before:bg-border before:content-['']";
export const TD_ACTION = `${PINNED} bg-card px-3 py-2 align-middle whitespace-nowrap transition-colors group-hover:bg-muted group-aria-selected:bg-muted`;
