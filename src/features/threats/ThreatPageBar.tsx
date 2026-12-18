import { createContext, useContext, type ReactNode } from 'react';

/** The name of the open threat page, set by ThreatPage so every page bar can show it. */
export const ThreatPageTitle = createContext<string | null>(null);

/**
 * The first row of every threat page: the page name, what it shows and its live meta on the left,
 * the page actions on the right. One row, one rhythm, so every page starts the same way.
 */
export function ThreatPageBar({ description, meta, actions }: { description: string; meta?: ReactNode; actions?: ReactNode }) {
  const title = useContext(ThreatPageTitle);
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
      <div className="flex min-w-0 flex-col gap-1">
        {title && <h2 className="text-sm font-semibold text-foreground">{title}</h2>}
        <p className="max-w-3xl text-xs text-muted-foreground" aria-live="polite">
          {description}
          {meta && <span className="text-foreground"> {meta}</span>}
        </p>
      </div>
      {actions && <div className="flex max-w-full shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
