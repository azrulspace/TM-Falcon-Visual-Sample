import { useMemo } from 'react';
import { Clock, ListOrdered, X } from 'lucide-react';
import { BentoCard } from '@/components/common/Bento';
import { PlainHeader, TablePagination } from '@/components/common/TableParts';
import { Button } from '@/components/ui/button';
import { useUiMode } from '@/hooks/useUiMode';
import { cn, EMPTY_VALUE } from '@/lib/utils';
import { dateLabel, hoursLabel } from '../summary';
import { formatValue, HEAT_MIN_TICKETS, placeDomain } from './aggregate';
import { NarrowedNote } from './QuestionControls';
import { hourRange, inBlock, MEASURES, spanLabel, startLabel, WEEKDAY_LONG, WEEKDAY_NAMES } from './query';
import type { exploreHours, ExploreSelection, ExTicket } from './model';
import { ToggleChip } from './parts';
import { usePage } from './usePage';

type Times = ReturnType<typeof exploreHours>;
type TimePick = Pick<ExploreSelection, 'weekday' | 'block' | 'hour'>;

const share = (part: number, all: number) => (all ? `${Math.round((part / all) * 100)}%` : '0%');

/**
 * When faults start: one sentence, a choice of day, and every hour of the day written out in full, in the four
 * parts of a day. Nothing has to be read off an axis, and "09:00 to 09:59" says where a fault at 09:03 is counted.
 * An hour or a day is a button that filters the page.
 */
export function FaultTimes({ times, dayTotals, pick, onPick, narrowedBy, onClearNarrowed }: { times: Times; dayTotals: readonly number[]; pick: TimePick; onPick: (pick: TimePick) => void; narrowedBy: string[]; onClearNarrowed: () => void }) {
  const { isTablet } = useUiMode();
  const measure = MEASURES.find((item) => item.value === times.measure)!;
  const slow = times.measure === 'restore';
  const max = Math.max(0, ...times.hours.map((item) => item.value ?? 0));
  const show = (value: number | null) => (value === null ? EMPTY_VALUE : formatValue(value, times.measure));
  const day = pick.weekday === null ? null : WEEKDAY_LONG[pick.weekday];
  const top = times.top === null ? null : times.hours[times.top];
  const chosen = (hour: number) => pick.hour === hour || (pick.block !== null && inBlock(hour, pick.block));
  const picked = pick.hour !== null || pick.block !== null;
  const plain = times.measure === 'count';
  return (
    <BentoCard
      title="When faults start"
      icon={Clock}
      description={`${measure.label}${plain ? '' : ` (${measure.unit})`} for each hour of the day. Select a day or an hour to filter the page.`}
      info={
        <>
          <p>Each row counts the faults that started within that hour. A fault at 09:03 and one at 09:58 are both in 09:00 to 09:59.</p>
          <p>Times are local time (MYT) on a 24-hour clock, so 13:00 is 1 PM.</p>
          {slow && <p>{`An hour with fewer than ${HEAT_MIN_TICKETS} tickets has no median and shows ${EMPTY_VALUE}.`}</p>}
        </>
      }
    >
      <NarrowedNote by={narrowedBy} onClear={onClearNarrowed} />
      <div className="flex flex-col gap-1" role="status" aria-live="polite">
        <p className="text-sm font-semibold text-foreground">
          {top ? (slow ? `Repairs take longest for faults that start from ${hourRange(top.hour)}${day ? ` on ${day}` : ''}` : `${plain ? 'Most faults start' : `${measure.label} is highest`} from ${hourRange(top.hour)}${day ? ` on ${day}` : ''}`) : 'No tickets to show by hour'}
        </p>
        {top && (
          <p className="text-xs text-muted-foreground">
            {plain ? `${show(top.value)} of ${show(times.total)} tickets${day ? ` on ${day}` : ''}, ${share(top.count, times.count)}.` : `${show(top.value)} ${slow ? 'median' : measure.unit}, ${top.count.toLocaleString('en-US')} tickets.`}
          </p>
        )}
      </div>
      <div role="group" aria-label="Day of the week" className="flex flex-wrap gap-1.5">
        <ToggleChip pressed={pick.weekday === null} onClick={() => onPick({ ...pick, weekday: null })}>
          Every day
        </ToggleChip>
        {WEEKDAY_LONG.map((name, index) => (
          <ToggleChip key={name} pressed={pick.weekday === index} onClick={() => onPick({ ...pick, weekday: pick.weekday === index ? null : index })}>
            {name}
            <span className="font-mono tabular-nums text-muted-foreground">{show(dayTotals[index])}</span>
          </ToggleChip>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-4">
        {times.parts.map((part) => (
          <section key={part.id} aria-label={part.label} className="flex min-w-0 flex-col gap-1 rounded-lg bg-muted p-3">
            <div className="flex items-baseline justify-between gap-2 px-2 pb-1">
              <h3 className="flex flex-wrap items-baseline gap-x-2 text-sm font-semibold text-foreground">
                {part.label}
                <span className="text-xs font-normal tabular-nums text-muted-foreground">{spanLabel(part.from, part.to)}</span>
              </h3>
              <span className="shrink-0 text-xs text-muted-foreground">
                <span className="font-mono font-semibold tabular-nums text-foreground">{show(part.value)}</span>
                {plain && ` · ${share(part.count, times.count)}`}
              </span>
            </div>
            {times.hours.slice(part.from, part.to).map((item) => {
              const active = chosen(item.hour);
              return (
                <button
                  key={item.hour}
                  type="button"
                  aria-pressed={active}
                  aria-label={`${hourRange(item.hour)}: ${show(item.value)} ${measure.unit}${item.hour === times.top ? ', the highest' : ''}`}
                  onClick={() => onPick({ weekday: pick.weekday, block: null, hour: pick.hour === item.hour ? null : item.hour })}
                  className={cn(
                    'grid grid-cols-[7.5rem_minmax(0,1fr)_3.5rem] items-center gap-2 rounded-md px-2 text-left text-xs transition-colors hover:bg-card focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary',
                    isTablet ? 'h-11' : 'h-7',
                    active ? 'bg-segment-active font-semibold text-foreground' : picked ? 'text-muted-foreground' : 'text-foreground',
                  )}
                >
                  <span className="whitespace-nowrap font-mono tabular-nums">{hourRange(item.hour)}</span>
                  <span aria-hidden="true" className="h-2.5">
                    <span className={cn('block h-full rounded-r-[3px]', active || (!picked && item.hour === times.top) ? 'bg-primary' : 'bg-status-info-border')} style={{ width: `${max && item.value ? Math.max(2, (item.value / max) * 100) : 0}%` }} />
                  </span>
                  <span className="text-right font-mono tabular-nums">{show(item.value)}</span>
                </button>
              );
            })}
          </section>
        ))}
      </div>
    </BentoCard>
  );
}

const PAGE = 10;

/** The tickets behind the picked day, hour and chart parts, so every number above can be checked. */
export function FaultTickets({ tickets, listKey, pickLabel, onClear }: { tickets: readonly ExTicket[]; listKey: string; pickLabel: string | null; onClear: () => void }) {
  const paging = usePage(listKey, tickets.length, PAGE);
  const shown = tickets.slice((paging.page - 1) * paging.size, paging.page * paging.size);
  const exact = useMemo(() => tickets.some((ticket) => ticket.minute !== undefined), [tickets]);
  return (
    <BentoCard
      className="xl:col-span-7"
      flush
      title={pickLabel ? `Tickets, ${pickLabel}` : 'Tickets in this view'}
      label="Tickets in this view"
      icon={ListOrdered}
      description={`${tickets.length.toLocaleString('en-US')} ${tickets.length === 1 ? 'ticket' : 'tickets'}, newest first.${exact ? '' : ' The ticket file gives the hour a fault started, not the minute.'}`}
      action={
        pickLabel && (
          <Button variant="outline" size="sm" className="h-8 gap-1.5 px-3 text-xs" onClick={onClear}>
            <X className="size-3.5" />
            Clear time
          </Button>
        )
      }
    >
      <div className="flex-1 overflow-x-auto">
        <table className="w-full border-collapse text-xs">
          <thead className="bg-muted">
            <tr>
              {['Date', 'Fault started', 'Exchange', 'Cable', 'Restore time', 'Source'].map((label) => (
                <PlainHeader key={label} className="px-3">
                  {label}
                </PlainHeader>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {shown.map((ticket, index) => (
              <tr key={`${ticket.date}-${ticket.hour}-${ticket.element}-${paging.page}-${index}`} className="h-9">
                <td className="whitespace-nowrap px-3 text-foreground">{`${WEEKDAY_NAMES[ticket.weekday]}, ${dateLabel(ticket.date)}`}</td>
                <td className="whitespace-nowrap px-3 font-mono tabular-nums text-foreground">{startLabel(ticket)}</td>
                <td className="whitespace-nowrap px-3 text-foreground">{placeDomain('exchange', ticket.exchange).title}</td>
                <td className="whitespace-nowrap px-3 font-mono text-muted-foreground">{ticket.element ?? EMPTY_VALUE}</td>
                <td className="whitespace-nowrap px-3 font-mono tabular-nums text-foreground">{hoursLabel(ticket.restoreHours)}</td>
                <td className="px-3 text-muted-foreground">{ticket.sample ? 'Sample' : 'Staging'}</td>
              </tr>
            ))}
            {!tickets.length && (
              <tr>
                <td colSpan={6} className="px-3 py-8 text-center text-muted-foreground">
                  No tickets here. Choose another hour or day.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {tickets.length > PAGE && <TablePagination range page={paging.page} pageSize={paging.size} total={tickets.length} noun={['ticket', 'tickets']} onPage={paging.setPage} onPageSize={paging.setSize} />}
    </BentoCard>
  );
}
