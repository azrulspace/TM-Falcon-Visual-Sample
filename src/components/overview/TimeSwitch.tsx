import { useEffect, useState } from 'react';
import { CalendarDays, WifiOff } from 'lucide-react';
import { DateRangeCalendar } from '@/components/common/DateRangeCalendar';
import { SegmentedRadio } from '@/components/common/SegmentedRadio';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useOverview } from '@/contexts/OverviewContext';
import { useUiMode } from '@/hooks/useUiMode';
import { rangeLabel } from '@/lib/calendar';
import { cn } from '@/lib/utils';

const MODES = [
  { value: 'Waiting', label: 'Waiting' },
  { value: 'History', label: 'History' },
] as const;

/** Which events the Overview shows: those that wait now, or those of picked dates. Stands beside Layers. */
export function TimeSwitch() {
  const { timeMode, setTimeMode, historyRange, setHistoryRange, closePopup } = useOverview();
  const { isTablet, viewportWidth } = useUiMode();
  const [picking, setPicking] = useState(false);
  return (
    <div className="pointer-events-auto flex items-center gap-2">
      <SegmentedRadio
        label="Events to show"
        options={MODES}
        value={timeMode}
        onChange={(mode) => {
          if (mode === timeMode) return;
          closePopup();
          setTimeMode(mode);
          setPicking(mode === 'History' && !historyRange);
        }}
      />
      {timeMode === 'History' && (
        <Popover open={picking} onOpenChange={setPicking}>
          <PopoverTrigger
            render={
              <Button variant="outline" className={cn('gap-1.5 bg-popover hover:bg-muted', isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs')}>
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
                setHistoryRange(range);
                setPicking(false);
              }}
            />
          </PopoverContent>
        </Popover>
      )}
    </div>
  );
}

/** Says when the map is not live: no connection, or paused from the account menu. Nothing while all is well. */
export function NotLiveNotice() {
  const { liveState, setLiveState } = useOverview();
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const read = () => setOnline(navigator.onLine);
    window.addEventListener('online', read);
    window.addEventListener('offline', read);
    return () => {
      window.removeEventListener('online', read);
      window.removeEventListener('offline', read);
    };
  }, []);
  if (online && liveState === 'live') return null;
  return (
    <div role="status" className="pointer-events-auto flex items-center gap-2 rounded-lg border border-status-warning-border bg-popover px-3 py-1.5 text-xs text-foreground">
      <WifiOff className="size-3.5 shrink-0 text-status-warning" />
      {online ? 'Live data is paused.' : 'No connection. The map shows the last events received.'}
      {online && (
        <button type="button" onClick={() => setLiveState('live')} className="cursor-pointer font-semibold text-link hover:text-link-hover focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary">
          Resume
        </button>
      )}
    </div>
  );
}
