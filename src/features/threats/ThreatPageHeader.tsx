import { Link } from 'react-router-dom';
import { ChevronRight, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ThreatDefinition } from './types';

export interface ThreatSummaryCell {
  key: string;
  label: string;
  value: string;
  to: string;
  icon: LucideIcon;
  iconClass: string;
}

/**
 * Header of a threat page: breadcrumb, title, one line purpose and a summary strip that stays
 * the same in every section. Each cell opens the matching page, already filtered.
 */
export function ThreatPageHeader({ threat, cells }: { threat: ThreatDefinition; cells: ThreatSummaryCell[] }) {
  return (
    <header className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <span>Threats</span>
          <ChevronRight className="size-3" />
          <span className="font-semibold text-foreground">{threat.name}</span>
        </nav>
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">{threat.name}</h1>
          <p className="mt-0.5 text-xs text-muted-foreground">{threat.description}</p>
        </div>
      </div>

      {cells.length > 0 && (
        <div className={cn('grid grid-cols-2 overflow-hidden rounded-xl border border-border bg-card shadow-xs', cells.length >= 4 ? 'lg:grid-cols-4' : cells.length === 3 ? 'lg:grid-cols-3' : '')}>
          {cells.map((cell, index) => (
            <Link
              key={cell.key}
              to={cell.to}
              className={cn(
                'group flex min-h-[72px] flex-col justify-center gap-1 border-border px-4 py-3 transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary',
                index % 2 === 1 && 'border-l',
                index >= 2 && 'border-t lg:border-t-0',
                index >= 1 && 'lg:border-l',
              )}
            >
              <span className="flex items-center justify-between text-xs text-muted-foreground group-hover:text-foreground">
                {cell.label}
                <cell.icon className={cn('size-4 shrink-0', cell.iconClass)} strokeWidth={1.5} />
              </span>
              <span className="text-2xl font-bold tabular-nums text-foreground">{cell.value}</span>
            </Link>
          ))}
        </div>
      )}
    </header>
  );
}
