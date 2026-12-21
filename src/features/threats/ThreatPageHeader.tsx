import { Link } from 'react-router-dom';
import { Activity, ChevronRight, type LucideIcon } from 'lucide-react';
import { MetricStrip, type StatTone } from '@/components/common/Bento';
import { ThreatIcon } from './ThreatIcon';
import type { ThreatDefinition } from './types';

export interface ThreatSummaryCell {
  key: string;
  label: string;
  value: string;
  to: string;
  icon: LucideIcon;
  tone: StatTone;
  /** A short line under the value. */
  hint?: string;
}

export interface ThreatCrumb {
  label: string;
  to?: string;
}

const CRUMB_LINK = 'rounded transition-colors hover:text-foreground focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary';

/**
 * Header of a threat page: the full trail (threat, section, page, each one a link back), title,
 * one line purpose and the summary tiles that stay the same in every section. Each tile opens the
 * matching page, already filtered.
 */
export function ThreatPageHeader({ threat, crumbs, cells }: { threat: ThreatDefinition; crumbs: ThreatCrumb[]; cells: ThreatSummaryCell[] }) {
  return (
    <header className="flex flex-col gap-5">
      <div className="flex flex-col gap-3">
        <nav aria-label="Breadcrumb">
          <ol className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <li>Threats</li>
            {crumbs.map((crumb, index) => (
              <li key={crumb.label} className="flex items-center gap-1.5">
                <ChevronRight aria-hidden="true" className="size-3" />
                {crumb.to && index < crumbs.length - 1 ? (
                  <Link to={crumb.to} className={CRUMB_LINK}>
                    {crumb.label}
                  </Link>
                ) : (
                  <span aria-current={index === crumbs.length - 1 ? 'page' : undefined} className="font-semibold text-foreground">
                    {crumb.label}
                  </span>
                )}
              </li>
            ))}
          </ol>
        </nav>
        <div className="flex min-w-0 items-center gap-3">
          <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-border bg-card text-foreground shadow-xs">
            <ThreatIcon threatId={threat.id} className="size-5" />
          </span>
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">{threat.name}</h1>
            <p className="mt-0.5 text-xs text-muted-foreground">{threat.description}</p>
          </div>
        </div>
      </div>

      {cells.length > 0 && (
        <MetricStrip
          title="At a glance"
          description="Live counts for this threat. Each one opens its page, already filtered."
          icon={Activity}
          items={cells.map((cell) => ({
            key: cell.key,
            label: (
              <span className="flex items-center gap-1.5">
                <cell.icon aria-hidden="true" className="size-3.5 shrink-0" strokeWidth={1.75} />
                {cell.label}
              </span>
            ),
            value: cell.value,
            caption: cell.hint,
            tone: cell.tone,
            to: cell.to,
          }))}
        />
      )}
    </header>
  );
}
