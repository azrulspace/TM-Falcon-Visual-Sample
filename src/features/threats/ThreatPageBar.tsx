import { createContext, useContext, useState, type ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { cn } from '@/lib/utils';

/** The name of the open threat page, set by ThreatPage so every page bar can show it. Null where the selected tab already says it (Animal and rodent). */
export const ThreatPageTitle = createContext<string | null>(null);

/** Router state of a link that leaves a section: the page to go back to. */
export interface CameFrom {
  from: { label: string; to: string };
}

/**
 * The first row of every threat page: the page name, what it shows and its live meta on the left,
 * the page actions on the right. A page opened from another section starts with the way back. One row, one rhythm, so every page starts the same way.
 */
export function ThreatPageBar({ description, meta, actions }: { description: string; meta?: ReactNode; actions?: ReactNode }) {
  const title = useContext(ThreatPageTitle);
  const { state } = useLocation();
  // Read once: a filter replaces the address and would drop the way back.
  const [from] = useState(() => (state as Partial<CameFrom> | null)?.from);
  return (
    <div className={cn('flex flex-wrap justify-between gap-x-4 gap-y-3', title ? 'items-end' : 'items-center')}>
      <div className="flex min-w-0 flex-col gap-1">
        {from && (
          <Link to={from.to} className="mb-1 inline-flex min-h-6 w-fit items-center gap-1.5 rounded text-xs font-medium text-link hover:text-link-hover hover:underline focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary">
            <ArrowLeft aria-hidden="true" className="size-3.5" />
            Back to {from.label}
          </Link>
        )}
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
