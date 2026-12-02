import React, { useMemo } from 'react';
import { ClipboardList, ShieldAlert, Briefcase, Activity } from 'lucide-react';
import { useEvents } from '@/contexts/EventsContext';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';
import { getInboxCounts } from '@/data/eventSelectors';
import type { FalconEvent } from '@/data/events';

/** Total clears every filter; the other cards set one filter (E1). */
export type QuickFilterKey = 'total' | 'high_risk' | 'with_case' | 'last_24h';

export interface SummaryStripProps {
  eventsOverride?: FalconEvent[];
  activeQuickFilter: QuickFilterKey | null;
  onSelectQuickFilter: (key: QuickFilterKey | null) => void;
}

export const SummaryStrip: React.FC<SummaryStripProps> = ({
  eventsOverride,
  activeQuickFilter,
  onSelectQuickFilter,
}) => {
  const { events: contextEvents } = useEvents();
  const { resolvedMode, orientation } = useUiMode();
  const isTablet = resolvedMode === 'tablet';
  const isPortrait = orientation === 'portrait';
  const isTabletPortrait = isTablet && isPortrait;

  const dataset = eventsOverride || contextEvents;

  // Single source of truth calculation from eventSelectors.ts
  const kpis = useMemo(() => {
    return getInboxCounts(dataset);
  }, [dataset]);

  const cells: {
    key: QuickFilterKey;
    label: string;
    value: number;
    icon: React.ReactNode;
    activeClass: string;
  }[] = [
    {
      key: 'total',
      label: 'Total events',
      value: kpis.total,
      icon: <ClipboardList className="size-4 text-muted-foreground shrink-0" />,
      activeClass: 'bg-primary/10 ring-1 ring-inset ring-primary/40',
    },
    {
      key: 'high_risk',
      label: 'High risk',
      value: kpis.highRisk,
      icon: <ShieldAlert className="size-4 text-severity-critical shrink-0" />,
      activeClass: 'bg-severity-critical-tint ring-1 ring-inset ring-severity-critical',
    },
    {
      key: 'with_case',
      label: 'With case',
      value: kpis.withCase,
      icon: <Briefcase className="size-4 text-status-info shrink-0" />,
      activeClass: 'bg-status-info-tint ring-1 ring-inset ring-status-info-border',
    },
    {
      key: 'last_24h',
      label: 'Last 24 hours',
      value: kpis.last24h,
      icon: <Activity className="size-4 text-muted-foreground shrink-0" />,
      activeClass: 'bg-primary/10 ring-1 ring-inset ring-primary/40',
    },
  ];

  return (
    <div
      className={cn(
        'w-full rounded-xl border border-border bg-card shadow-xs mb-4 select-none shrink-0 overflow-hidden',
        isTabletPortrait
          ? 'grid grid-cols-2 divide-x divide-y divide-border min-h-[140px]'
          : 'h-[74px] flex overflow-x-auto no-scrollbar lg:grid lg:grid-cols-4 divide-x divide-border'
      )}
    >
      {cells.map((cell) => {
        const isActive = activeQuickFilter === cell.key;
        return (
          <button
            key={cell.key}
            type="button"
            aria-pressed={isActive}
            onClick={() => onSelectQuickFilter(cell.key === 'total' || !isActive ? cell.key : null)}
            className={cn(
              'flex flex-col justify-center px-4 text-left transition-all cursor-pointer group shrink-0 min-h-[56px]',
              isTabletPortrait ? 'py-3 w-full' : 'h-full min-w-[190px] lg:min-w-0 lg:shrink',
              isActive ? cell.activeClass : 'hover:bg-muted/40'
            )}
            title={cell.key === 'total' ? 'Show all events' : `Filter by ${cell.label}`}
          >
            <div className="flex items-center justify-between text-xs text-muted-foreground group-hover:text-foreground">
              <span className="font-normal truncate">{cell.label}</span>
              {cell.icon}
            </div>
            <div className="text-2xl font-bold text-foreground tracking-tight tabular-nums mt-0.5">
              {cell.value}
            </div>
          </button>
        );
      })}
    </div>
  );
};
