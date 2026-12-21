import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, CalendarX, Search, SearchX } from 'lucide-react';
import { RelativeTime } from '@/components/common/RelativeTime';
import { StatusBadge } from '@/components/common/StatusBadge';
import { TableEmpty, TableError, TableLoading, tableFieldClass } from '@/components/common/TableParts';
import { Button, buttonVariants } from '@/components/ui/button';
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useEvents } from '@/contexts/EventsContext';
import type { FalconEvent } from '@/data/events';
import { EventRiskLevel } from '@/features/eventRisk/EventRiskLevel';
import { useUiMode } from '@/hooks/useUiMode';
import { formatAbsoluteMYT, getCapturedInstant } from '@/lib/dateTime';
import { cn, formatId } from '@/lib/utils';
import { useTags, useTagsLoad } from './hooks';
import { plural, tagUsageHref, taggedEventIds } from './rules';
import { TagChip } from './TagChip';
import { TagDialogContent } from './TagDialogContent';
import { listTagEvents, searchTagEvents, tagEventHref, TAG_EVENTS_STEP } from './tagEvents';
import { closeTagEvents, useTagEventsRequest } from './tagEventsRequest';

const isNewTabClick = (event: React.MouseEvent) => event.metaKey || event.ctrlKey || event.shiftKey;

/** Relative capture time with the absolute time in a tooltip. "About" marks a time worked out from a stored age. */
function CapturedTime({ captured }: { captured: string }) {
  const instant = getCapturedInstant(captured);
  if (!instant || instant.exact) return <RelativeTime date={captured} />;
  return (
    <Tooltip>
      <TooltipTrigger render={<span className="text-xs tabular-nums text-muted-foreground">{captured}</span>} />
      <TooltipContent className="font-mono text-xs">About {formatAbsoluteMYT(instant.date)}</TooltipContent>
    </Tooltip>
  );
}

function EventRow({ event }: { event: FalconEvent }) {
  const navigate = useNavigate();
  const { isTablet } = useUiMode();
  const href = tagEventHref(event.id);
  const openEvent = () => {
    closeTagEvents();
    navigate(href);
  };
  return (
    <li
      data-tag-event={event.id}
      tabIndex={0}
      aria-label={`${event.id}, ${event.type}. Press Enter to open.`}
      onClick={(click) => {
        if ((click.target as HTMLElement).closest('a, button')) return;
        if (isNewTabClick(click)) window.open(href, '_blank', 'noopener');
        else openEvent();
      }}
      onKeyDown={(key) => {
        if (key.key === 'Enter' && key.target === key.currentTarget) openEvent();
      }}
      className="flex min-h-[84px] cursor-pointer items-center gap-3 px-2 py-2 outline-hidden transition-colors hover:bg-muted focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary"
    >
      <div className="h-10 w-14 shrink-0 overflow-hidden rounded-[6px] border border-border bg-muted max-sm:hidden">
        {event.snapshots[0] && <img src={event.snapshots[0]} alt="" loading="lazy" className="size-full object-cover" />}
      </div>
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-x-2">
          <span className="whitespace-nowrap font-mono text-xs font-semibold text-primary">{formatId(event.id)}</span>
          <CapturedTime captured={event.captured} />
        </div>
        <p className="truncate text-foreground" title={event.type}>
          {event.type}
        </p>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-2">
        <EventRiskLevel event={event} />
        <StatusBadge status={event.state} size="sm" tone="neutral" />
      </div>
      <Link
        to={href}
        aria-label={`View ${event.id}`}
        onClick={(click) => {
          if (!isNewTabClick(click)) closeTagEvents();
        }}
        className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'shrink-0 gap-1.5', isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs')}
      >
        View
        <ArrowRight className="size-3.5" />
      </Link>
    </li>
  );
}

function TagEvents({ tagId }: { tagId: string }) {
  const { doc, getTag } = useTags();
  const { events } = useEvents();
  const { isTablet } = useUiMode();
  const load = useTagsLoad();
  const [query, setQuery] = useState('');
  const [shown, setShown] = useState(TAG_EVENTS_STEP);
  const tag = getTag(tagId);
  const ids = useMemo(() => taggedEventIds(doc, [tagId]), [doc, tagId]);
  const all = useMemo(() => listTagEvents(ids, events), [ids, events]);
  const total = ids.length;
  const searchable = total > TAG_EVENTS_STEP;
  const matching = searchable ? searchTagEvents(all, query) : all;
  const missing = total - all.length;
  const control = isTablet ? 'h-11 px-4 text-sm' : 'h-9 px-3.5 text-xs';

  return (
    <div className="min-w-0 space-y-3 text-xs">
      <DialogHeader className="gap-2 pr-8">
        <DialogTitle>
          <span className="text-xs font-semibold text-muted-foreground">Events tagged</span>
          <span className="sr-only"> {tag?.name}</span>
        </DialogTitle>
        <div className="flex flex-wrap items-center gap-2">
          <TagChip tagId={tagId} eventsLink={false} />
          <span className="text-sm font-semibold text-foreground">{plural(total, 'event')}</span>
        </div>
        <DialogDescription className={cn('text-xs', tag?.status !== 'Inactive' && 'sr-only')}>
          {tag?.status === 'Inactive' ? 'Inactive. Events keep this tag.' : 'Events with this tag, newest first.'}
        </DialogDescription>
      </DialogHeader>

      {load.status === 'loading' ? (
        <TableLoading label="Loading events" rows={4} />
      ) : load.status === 'error' ? (
        <TableError message={load.message ?? 'Unable to load tags. Try again.'} onRetry={load.retry} />
      ) : total === 0 ? (
        <TableEmpty icon={<CalendarX className="size-5" />} title="No events have this tag." />
      ) : (
        <>
          {searchable && (
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                type="search"
                value={query}
                onChange={(change) => {
                  setQuery(change.target.value);
                  setShown(TAG_EVENTS_STEP);
                }}
                placeholder="Search by ID or type"
                aria-label="Search by ID or type"
                className={cn(tableFieldClass, 'w-full pl-8', isTablet && 'h-11 text-sm')}
              />
            </div>
          )}
          <p className="sr-only" role="status">
            Showing {Math.min(shown, matching.length)} of {plural(matching.length, 'event')}.
          </p>
          <div className="-mx-2 max-h-[50dvh] overflow-y-auto">
            {matching.length === 0 && query ? (
              <TableEmpty icon={<SearchX className="size-5" />} title="No events match your search." />
            ) : (
              <ul aria-label="Tagged events" className="divide-y divide-border">
                {matching.slice(0, shown).map((event) => (
                  <EventRow key={event.id} event={event} />
                ))}
              </ul>
            )}
            {matching.length > shown && (
              <div className="flex justify-center border-t border-border p-2">
                <Button type="button" variant="ghost" size="sm" className={control} onClick={() => setShown((count) => count + TAG_EVENTS_STEP)}>
                  Show {TAG_EVENTS_STEP} more
                </Button>
              </div>
            )}
          </div>
          {missing > 0 && <p className="text-muted-foreground">{plural(missing, 'tagged event')} could not be loaded.</p>}
        </>
      )}

      {total > 0 && (
        // No footer band, so the space below the button equals the space above the title.
        <DialogFooter className="m-0 rounded-none border-t-0 bg-transparent p-0">
          <Link to={tagUsageHref(tagId)} onClick={(click) => !isNewTabClick(click) && closeTagEvents()} className={cn(buttonVariants(), control, 'font-semibold')}>
            View all {total} in Event inbox
          </Link>
        </DialogFooter>
      )}
    </div>
  );
}

/** "TagEventsDialog": the events of one tag. Opened from the Events count, "View events" and the tag chip popover. */
export function TagEventsDialog() {
  const request = useTagEventsRequest();
  const { pathname, search } = useLocation();
  // Any navigation, including Back, closes the dialog.
  useEffect(() => closeTagEvents(), [pathname, search]);
  return (
    <Dialog open={Boolean(request?.open)} onOpenChange={(open) => !open && closeTagEvents()}>
      {request && (
        <TagDialogContent className="sm:max-w-2xl" finalFocus={() => request.returnFocus() ?? true}>
          <TagEvents key={request.key} tagId={request.tagId} />
        </TagDialogContent>
      )}
    </Dialog>
  );
}
