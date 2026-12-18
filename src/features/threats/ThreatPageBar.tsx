import type { ReactNode } from 'react';

/**
 * The first row of every threat page: what the page shows and its live meta on the left, the
 * page actions on the right. One row, one height, so every page starts at the same rhythm.
 */
export function ThreatPageBar({ description, meta, actions }: { description: string; meta?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <p className="min-w-0 text-xs text-muted-foreground" aria-live="polite">
        {description}
        {meta && <span className="text-foreground"> {meta}</span>}
      </p>
      {actions && <div className="flex max-w-full shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
