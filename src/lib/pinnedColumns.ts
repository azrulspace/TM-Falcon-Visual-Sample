/** Pure rules for tables with pinned columns. The component is components/common/PinnedScroll. */

export type PinSide = 'left' | 'right';

export interface PinInfo {
  side: PinSide;
  /** The column that borders the scrolling content, which carries the separator. */
  edge: boolean;
}

/** Whether a column is pinned. Lists are given from left to right, as the columns appear. */
export function pinInfo(id: string, pinLeft: readonly string[], pinRight: readonly string[]): PinInfo | undefined {
  const left = pinLeft.indexOf(id);
  if (left >= 0) return { side: 'left', edge: left === pinLeft.length - 1 };
  const right = pinRight.indexOf(id);
  if (right >= 0) return { side: 'right', edge: right === 0 };
  return undefined;
}

/**
 * Distance of each pinned column from its own side, from the widths the browser gave them.
 * A column that is not shown has no width and takes no room.
 */
export function pinOffsets(ids: readonly string[], widthOf: (id: string) => number, side: PinSide) {
  const offsets: Record<string, number> = {};
  let total = 0;
  for (const id of side === 'left' ? ids : [...ids].reverse()) {
    offsets[id] = total;
    total += widthOf(id);
  }
  return { offsets, total };
}

/** Whether content is hidden under each side. Both are false when the table fits. */
export function scrolledUnder(scrollLeft: number, clientWidth: number, scrollWidth: number) {
  const room = scrollWidth - clientWidth;
  // Fractions of a pixel appear with browser zoom, so one pixel is not counted.
  return { left: room > 1 && scrollLeft > 1, right: room > 1 && scrollLeft < room - 1 };
}
