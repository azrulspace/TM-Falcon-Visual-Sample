import { useState } from 'react';
import { CalendarClock, ChevronLeft, ChevronRight, Clock3 } from 'lucide-react';
import { BentoCard } from '@/components/common/Bento';
import { CardSelect } from '@/components/common/CardSelect';
import { Button } from '@/components/ui/button';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';
import { ValueColumns } from './charts';
import { DAY_GROUPS, DAY_PARTS, GRAINS, hourCounts, isSampleSplit, pickWindow, seriesWindows, ticketSeries, weekdayCounts, type DayGroup, type DayPart, type Grain } from './series';
import { WEEKDAYS, type TicketFilter } from './summary';

const TM = 'TM NTT FIBER 2025 and 2026';
const number = (value: number) => value.toLocaleString('en-US');
const hour = (value: number) => `${String(value).padStart(2, '0')}:00`;
const peakOf = (values: readonly number[]) => values.indexOf(Math.max(...values));
const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);
/** TM publishes months, hours and weekdays; a finer split is dealt from those totals until the tickets are connected. */
const SAMPLE = 'Sample split: TM publishes this total, not its parts.';
const GRAIN_TEXT: Record<Grain, { title: string; one: string }> = {
  month: { title: 'Tickets by month', one: 'month' },
  week: { title: 'Tickets by week', one: 'week' },
  day: { title: 'Tickets by day', one: 'day' },
};

/** Tickets over time. The dropdown changes the step; a click on a month or week opens its days. */
function OverTime({ filter }: { filter: TicketFilter }) {
  const { isTablet } = useUiMode();
  const [grain, setGrain] = useState<Grain>('month');
  const [asked, setAsked] = useState<string | null>(null);
  const windows = seriesWindows(filter, grain);
  const chosen = pickWindow(windows, asked);
  const at = windows.findIndex((item) => item.value === chosen);
  const points = ticketSeries(filter, grain, chosen);
  const total = sum(points.map((point) => point.value));
  const busiest = points[peakOf(points.map((point) => point.value))];
  const partial = points.some((point) => point.partial);
  const sample = grain !== 'month' && isSampleSplit(filter);
  const step = cn('p-0', isTablet ? 'size-11' : 'size-8');
  const show = (next: Grain, stretch: string | null) => {
    setGrain(next);
    setAsked(stretch);
  };
  return (
    <BentoCard
      title={GRAIN_TEXT[grain].title}
      icon={CalendarClock}
      description={grain === 'month' ? (partial ? 'The last month is not complete in the data, so it is drawn lighter.' : 'Every month of the filter.') : sample ? SAMPLE : grain === 'week' ? 'Weeks start on Monday. A lighter bar is a week cut short by the year or the data.' : 'Every day of the month, quiet days too.'}
      info={
        <>
          <p>Choose months, weeks or days. A click on a month or a week opens its days.</p>
          <p>Weekly and daily counts come from single tickets at AAR and TPG. Everywhere else they are sample data that add up to TM&apos;s monthly totals.</p>
        </>
      }
      action={<CardSelect label="Step of the chart" value={grain} onChange={(next) => show(next, next === 'week' ? (chosen?.slice(0, 4) ?? null) : chosen)} options={GRAINS} />}
      source={`${TM}: alarm start time (created time where it is blank)`}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p role="status" aria-live="polite" className="text-xs text-muted-foreground">
          <span className="font-semibold tabular-nums text-foreground">{number(total)}</span> tickets{chosen && <> in {windows[at].label}</>}
          {total > 0 && (
            <>
              . Busiest {GRAIN_TEXT[grain].one}: <span className="font-semibold text-foreground">{busiest.title}</span> with {number(busiest.value)}.
            </>
          )}
        </p>
        {chosen && windows.length > 1 && (
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="sm" className={step} aria-label={grain === 'day' ? 'Previous month' : 'Previous year'} disabled={at <= 0} onClick={() => setAsked(windows[at - 1].value)}>
              <ChevronLeft className="size-4" />
            </Button>
            <CardSelect label={grain === 'day' ? 'Month' : 'Year'} value={chosen} onChange={setAsked} options={windows} />
            <Button variant="ghost" size="sm" className={step} aria-label={grain === 'day' ? 'Next month' : 'Next year'} disabled={at >= windows.length - 1} onClick={() => setAsked(windows[at + 1].value)}>
              <ChevronRight className="size-4" />
            </Button>
          </div>
        )}
      </div>
      <ValueColumns
        label={`Animal tickets by ${GRAIN_TEXT[grain].one}`}
        className="h-52"
        unit=" tickets"
        items={points.map((point) => ({ key: point.key, label: point.label, title: point.title, value: point.value, light: point.partial, group: point.group }))}
        {...(grain !== 'day' && { pickHint: 'Click to see the days', onPick: (item) => show('day', points.find((point) => point.key === item.key)!.month) })}
      />
    </BentoCard>
  );
}

function TimeOfDay({ filter }: { filter: TicketFilter }) {
  const { isTablet } = useUiMode();
  const [group, setGroup] = useState<DayGroup>('all');
  const hours = hourCounts(filter, group);
  const peak = peakOf(hours);
  const total = sum(hours);
  return (
    <BentoCard
      title="Time of day"
      icon={Clock3}
      description={group !== 'all' && isSampleSplit(filter) ? SAMPLE : total ? `The busiest hour was ${hour(peak)}, with ${number(hours[peak])} of ${number(total)} alarms.` : 'No alarms in this choice.'}
      action={<CardSelect label="Days counted" value={group} onChange={setGroup} options={DAY_GROUPS} />}
      source={`${TM}: alarm start time (created time where it is blank)`}
      className="xl:col-span-8"
    >
      <ValueColumns label="Animal tickets by hour" className="h-44" unit=" alarms" items={hours.map((value, index) => ({ key: String(index), label: isTablet && index % 3 ? '' : String(index).padStart(2, '0'), title: `${hour(index)} to ${hour(index + 1)}`, value }))} />
    </BentoCard>
  );
}

function DayOfWeek({ filter }: { filter: TicketFilter }) {
  const [part, setPart] = useState<DayPart>('all');
  const days = weekdayCounts(filter, part);
  const peak = peakOf(days);
  const max = Math.max(1, ...days);
  // When every day has at least three quarters of the busiest one, the order says little.
  const close = Math.min(...days) > max * 0.75;
  return (
    <BentoCard
      title="Day of week"
      icon={CalendarClock}
      description={part !== 'all' && isSampleSplit(filter) ? SAMPLE : sum(days) ? `Busiest on ${WEEKDAYS[peak]}${close ? ', but the days are close.' : '.'}` : 'No alarms in this choice.'}
      action={<CardSelect label="Part of the day" value={part} onChange={setPart} options={DAY_PARTS} className="max-w-36" />}
      source={`${TM}: alarm start time`}
      className="xl:col-span-4"
    >
      <ul className="flex flex-1 flex-col justify-between gap-3">
        {days.map((value, index) => (
          <li key={WEEKDAYS[index]} className="grid grid-cols-[2.5rem_minmax(0,1fr)_3.5rem] items-center gap-3 text-xs">
            <span className={index === peak ? 'font-semibold text-foreground' : 'text-foreground'}>{WEEKDAYS[index]}</span>
            <span aria-hidden="true" className="block h-2 overflow-hidden rounded-full bg-border">
              <span className="block h-full rounded-full bg-primary" style={{ width: `${(value / max) * 100}%` }} />
            </span>
            <span className="text-right font-semibold tabular-nums text-foreground">{number(value)}</span>
          </li>
        ))}
      </ul>
    </BentoCard>
  );
}

/** When faults occur: over time, by hour and by weekday, each with its own dropdown. */
export function TimeCharts({ filter }: { filter: TicketFilter }) {
  return (
    <>
      <OverTime filter={filter} />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <TimeOfDay filter={filter} />
        <DayOfWeek filter={filter} />
      </div>
    </>
  );
}
