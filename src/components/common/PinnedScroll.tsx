import { useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { pinInfo, pinOffsets, scrolledUnder } from '@/lib/pinnedColumns';
import { cn } from '@/lib/utils';

export interface PinnedColumns {
  /** Column ids pinned to the left edge, from left to right. */
  pinLeft: readonly string[];
  /** Column ids pinned to the right edge, from left to right. */
  pinRight: readonly string[];
}

/** Attributes for the header and body cells of one column. Spread them on `th` and `td`. */
export function pinProps(id: string, { pinLeft, pinRight }: PinnedColumns) {
  const info = pinInfo(id, pinLeft, pinRight);
  if (!info) return {};
  return {
    'data-col': id,
    'data-pin': info.side,
    'data-pin-edge': info.edge ? '' : undefined,
    style: { [info.side]: `var(--pin_${id}, 0px)` },
  };
}

const STEP = 80;

/**
 * Horizontal scroll region of a table with pinned columns. Offsets follow the measured widths,
 * so they stay right after a window resize or a change of column widths. The separators show
 * only while content is scrolled under them. The table inside needs the class `pin_table`.
 */
export function PinnedScroll({ label, pinLeft, pinRight, className, children }: PinnedColumns & { label: string; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  // Runs after every render: rows, columns and the table itself can change.
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) return;
    const header = (id: string) => box.querySelector<HTMLElement>(`thead [data-col="${id}"]`);
    const edges = () => {
      const under = scrolledUnder(box.scrollLeft, box.clientWidth, box.scrollWidth);
      box.toggleAttribute('data-under-left', under.left);
      box.toggleAttribute('data-under-right', under.right);
    };
    const measure = () => {
      const widthOf = (id: string) => header(id)?.getBoundingClientRect().width ?? 0;
      for (const [ids, side] of [[pinLeft, 'left'], [pinRight, 'right']] as const) {
        const { offsets, total } = pinOffsets(ids, widthOf, side);
        for (const id of ids) box.style.setProperty(`--pin_${id}`, `${offsets[id]}px`);
        // Focused items scroll clear of the pinned columns.
        box.style.setProperty(side === 'left' ? 'scroll-padding-left' : 'scroll-padding-right', `${total}px`);
      }
      edges();
    };
    measure();
    const observer = new ResizeObserver(measure);
    [box, box.querySelector('table'), ...[...pinLeft, ...pinRight].map(header)].forEach((element) => element && observer.observe(element));
    box.addEventListener('scroll', edges, { passive: true });
    return () => {
      observer.disconnect();
      box.removeEventListener('scroll', edges);
    };
  });

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return;
    event.preventDefault();
    event.stopPropagation();
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    event.currentTarget.scrollBy({ left: event.key === 'ArrowLeft' ? -STEP : STEP, behavior: reduced ? 'auto' : 'smooth' });
  };

  return (
    <div ref={ref} role="region" aria-label={label} tabIndex={0} onKeyDown={onKeyDown} className={cn('overflow-x-auto focus-visible:outline focus-visible:outline-1 focus-visible:-outline-offset-1 focus-visible:outline-primary', className)}>
      {children}
    </div>
  );
}
