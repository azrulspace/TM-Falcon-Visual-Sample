import React, { useEffect, useState } from 'react';
import { CalendarDays, History, Radio } from 'lucide-react';
import { DateRangeCalendar } from '@/components/common/DateRangeCalendar';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useOverview } from '@/contexts/OverviewContext';
import { useUiMode } from '@/hooks/useUiMode';
import { rangeLabel, type DateRange } from '@/lib/calendar';
import { formatStagingLiveClock, getServerNow } from '@/lib/dateTime';
import { cn } from '@/lib/utils';
import { OVERVIEW_Z_INDEX } from './overviewLayers';

export interface TimeBarProps {
  timeMode: 'Active now' | 'History';
  onTimeModeChange: (mode: 'Active now' | 'History') => void;
  historyRange: DateRange | null;
  onHistoryRangeChange: (range: DateRange) => void;
}

const MODES = [
  { key: 'Active now', icon: Radio },
  { key: 'History', icon: History },
] as const;

/** The live clock, on its own so only this text updates every second. */
function LiveClock() {
  const [now, setNow] = useState(getServerNow);
  useEffect(() => {
    const timer = setInterval(() => setNow(getServerNow()), 1000);
    return () => clearInterval(timer);
  }, []);
  return <time className="whitespace-nowrap tabular-nums text-foreground">{formatStagingLiveClock(now)}</time>;
}

/** Bar under the Overview map: what is active now, or the events of picked History dates. */
export const TimeBar: React.FC<TimeBarProps> = ({ timeMode, onTimeModeChange, historyRange, onHistoryRangeChange }) => {
  const { liveState, closePopup } = useOverview();
  const { resolvedMode, viewportWidth } = useUiMode();
  const isTablet = resolvedMode === 'tablet';
  const [picking, setPicking] = useState(false);
  const controlHeight = isTablet ? 'h-11' : 'h-8';

  return (
    <div style={{ zIndex: OVERVIEW_Z_INDEX.headerAndBars }} className={cn('no-scrollbar relative flex w-full shrink-0 select-none items-center gap-4 overflow-x-auto border-t border-border bg-card px-4 text-xs', isTablet ? 'h-16' : 'h-12')} data-testid="overview-time-bar">
      <div role="radiogroup" aria-label="Time mode" className="flex shrink-0 items-center gap-0.5 rounded-lg border border-border bg-muted p-0.5">
        {MODES.map(({ key, icon: Icon }) => (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={timeMode === key}
            onClick={() => {
              if (timeMode === key) return;
              closePopup();
              onTimeModeChange(key);
              setPicking(key === 'History' && !historyRange);
            }}
            className={cn(
              'flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md px-3 font-semibold transition-colors focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary',
              isTablet ? 'h-11' : 'h-7',
              timeMode === key ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <Icon className="size-3.5" />
            {key}
          </button>
        ))}
      </div>
      {timeMode === 'History' && (
        <Popover open={picking} onOpenChange={setPicking}>
          <PopoverTrigger
            render={
              <Button variant="outline" className={cn(controlHeight, 'gap-1.5 px-3 text-xs')}>
                <CalendarDays className="size-3.5" />
                {historyRange ? rangeLabel(historyRange) : 'Pick dates'}
              </Button>
            }
          />
          <PopoverContent side="top" align="start" sideOffset={8} className="w-auto border border-border p-4">
            <DateRangeCalendar
              value={historyRange}
              months={viewportWidth < 640 ? 1 : 2}
              touch={isTablet}
              onChange={(range) => {
                onHistoryRangeChange(range);
                setPicking(false);
              }}
            />
          </PopoverContent>
        </Popover>
      )}
      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-border px-2.5 py-0.5 font-semibold text-foreground">
        <span className={cn('size-2 rounded-full', liveState === 'live' ? 'bg-status-online' : 'bg-status-stale')} />
        {liveState === 'live' ? 'Live' : 'Paused'}
      </span>
      <LiveClock />
    </div>
  );
};
