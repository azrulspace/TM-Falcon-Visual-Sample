import { useEffect, useState, type ReactElement, type ReactNode } from 'react';
import { CalendarDays, WifiOff } from 'lucide-react';
import { DateRangeCalendar } from '@/components/common/DateRangeCalendar';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useOverview } from '@/contexts/OverviewContext';
import { useUiMode } from '@/hooks/useUiMode';
import { rangeLabel } from '@/lib/calendar';
import { cn } from '@/lib/utils';

/** The calendar that picks the dates of past events, opened by `trigger`. */
function PastDates({ trigger, align, children }: { trigger: ReactElement; align: 'start' | 'end'; children: ReactNode }) {
  const { pastRange, setPastRange } = useOverview();
  const { isTablet, viewportWidth } = useUiMode();
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={trigger}>{children}</PopoverTrigger>
      <PopoverContent side="bottom" align={align} sideOffset={8} className="w-auto border border-border p-4">
        <DateRangeCalendar
          value={pastRange}
          months={viewportWidth < 640 ? 1 : 2}
          touch={isTablet}
          onChange={(range) => {
            setPastRange(range);
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

/** Opens the calendar from the threat bar. An icon where the bar is narrow. Once dates are picked the strip takes over. */
export function PastEventsButton() {
  const { pastRange } = useOverview();
  const { isTablet } = useUiMode();
  if (pastRange) return null;
  return (
    <PastDates align="start" trigger={<Button variant="outline" aria-label="Past events" className={cn('shrink-0 gap-1.5 font-semibold', isTablet ? 'size-11 p-0 text-sm xl:w-auto xl:px-3.5' : 'size-8 p-0 text-xs lg:w-auto lg:px-3')} />}>
      <CalendarDays className="size-4" />
      <span className={isTablet ? 'hidden xl:inline' : 'hidden lg:inline'}>Past events</span>
    </PastDates>
  );
}

/** Strip under the threat bar while past dates are on, so old events are never read as the current situation. */
export function PastEventsStrip() {
  const { pastRange, setPastRange } = useOverview();
  const { isTablet } = useUiMode();
  if (!pastRange) return null;
  const button = cn('font-semibold', isTablet ? 'h-11 px-4 text-sm' : 'h-7 px-3 text-xs');
  return (
    <section aria-label="Past events" className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-status-warning-border bg-status-warning-tint px-4 py-1.5 text-xs">
      <p role="status" className="mr-auto flex flex-wrap gap-x-3">
        <span className="font-semibold text-foreground">Past events, {rangeLabel(pastRange)}</span>
        <span className="text-muted-foreground">Not the current situation</span>
      </p>
      <span className="flex gap-2">
        <PastDates align="end" trigger={<Button variant="outline" className={button} />}>
          Change dates
        </PastDates>
        <Button className={button} onClick={() => setPastRange(null)}>
          Back to now
        </Button>
      </span>
    </section>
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
