import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface ThreatStep {
  label: string;
  /** The section the page sits in, shown above its name. */
  section: string;
  to: string;
}

const CARD = 'group flex min-w-0 flex-1 items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 shadow-xs transition-colors hover:border-border-strong focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary';

/** The page before and after the open one, so a reader can walk the whole threat without the tabs. */
export function ThreatPageSteps({ previous, next }: { previous: ThreatStep | null; next: ThreatStep | null }) {
  if (!previous && !next) return null;
  return (
    <nav aria-label="Previous and next page" className="mt-auto flex flex-col gap-3 border-t border-border pt-5 sm:flex-row">
      {previous ? (
        <Link to={previous.to} className={CARD}>
          <ArrowLeft aria-hidden="true" className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:-translate-x-0.5" />
          <span className="flex min-w-0 flex-col">
            <span className="text-xs text-muted-foreground">Previous · {previous.section}</span>
            <span className="truncate text-sm font-semibold text-foreground">{previous.label}</span>
          </span>
        </Link>
      ) : (
        <span className="hidden flex-1 sm:block" />
      )}
      {next ? (
        <Link to={next.to} className={cn(CARD, 'justify-end text-right')}>
          <span className="flex min-w-0 flex-col">
            <span className="text-xs text-muted-foreground">Next · {next.section}</span>
            <span className="truncate text-sm font-semibold text-foreground">{next.label}</span>
          </span>
          <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
        </Link>
      ) : (
        <span className="hidden flex-1 sm:block" />
      )}
    </nav>
  );
}
