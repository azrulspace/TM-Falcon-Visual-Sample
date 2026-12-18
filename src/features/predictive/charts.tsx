import { useEffect, useRef, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { PARTIAL_MONTH, type PredictionData } from './data';
import { average, monthLabel, monthName, percent, yearOf, type SiteForecast, type TestedMonth } from './model';

/** Key of a chart: each mark beside its meaning. */
function ChartKey({ items }: { items: ReadonlyArray<{ label: string; mark: string }> }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
      {items.map((item) => (
        <li key={item.label} className="flex items-center gap-1.5">
          <span aria-hidden="true" className={cn('shrink-0', item.mark)} />
          {item.label}
        </li>
      ))}
    </ul>
  );
}

const CAME = 'bg-status-stale';
const BAND = 'border border-ring bg-brand-primary';
const UNFINISHED = 'border border-dashed border-muted-foreground bg-muted';

/** Tickets per month, then the prediction for one month as a bar (average) with a line (likely range). */
export function MonthChart({ data, site }: { data: PredictionData; site: SiteForecast }) {
  const past = site.from !== null;
  const scroller = useRef<HTMLDivElement>(null);
  // On a narrow screen the chart opens on the prediction, at its right end.
  useEffect(() => {
    if (scroller.current) scroller.current.scrollLeft = scroller.current.scrollWidth;
  }, [site.from]);
  // A past prediction shows only what was known on that day.
  const months = data.months.slice(0, site.from ?? undefined);
  const max = Math.max(...months, site.high);
  const height = (value: number) => `calc((100% - 18px) * ${value / max})`;
  const next = past ? monthName(site.from!) : 'Next';
  return (
    <div className="flex flex-1 flex-col gap-3">
      <div ref={scroller} className="flex flex-1 overflow-x-auto overscroll-x-contain">
        <div role="img" aria-label={`Tickets per month: ${months.map((tickets, month) => `${monthLabel(month)} ${tickets}`).join(', ')}. Prediction: ${average(site.mean)} on average, likely ${site.low} to ${site.high}.`} className="flex min-w-[520px] flex-1 flex-col pr-1">
          <div className="flex min-h-44 flex-1 gap-1 border-b border-border">
            {months.map((tickets, month) => (
              <div key={month} title={`${monthLabel(month)}: ${tickets}${month === PARTIAL_MONTH ? ' so far' : ''}`} className="relative min-w-0 flex-1">
                {tickets > 0 && (
                  <span className="type-10 absolute inset-x-0 mb-1 text-center tabular-nums text-foreground" style={{ bottom: height(tickets) }}>
                    {tickets}
                  </span>
                )}
                <span className={cn('absolute inset-x-0 bottom-0 mx-auto block max-w-8 rounded-t-sm', tickets === 0 ? 'bg-border-strong' : month === PARTIAL_MONTH ? cn(UNFINISHED, 'border-b-0') : CAME)} style={{ height: tickets ? height(tickets) : 2 }} />
              </div>
            ))}
            <div title={`Prediction: ${average(site.mean)} on average, likely ${site.low} to ${site.high}`} className="relative ml-1 min-w-0 flex-1">
              <span className="type-10 absolute inset-x-0 mb-1 text-center font-semibold tabular-nums text-link" style={{ bottom: height(site.high) }}>
                {average(site.mean)}
              </span>
              <span className="absolute inset-x-0 bottom-0 mx-auto w-3 border-t-2 border-ring" style={{ height: height(site.high) }} />
              <span className="absolute inset-x-0 bottom-0 mx-auto w-0.5 bg-primary" style={{ height: height(site.high) }} />
              <span className="absolute inset-x-0 bottom-0 mx-auto block max-w-8 rounded-t-sm bg-primary" style={{ height: height(site.mean) }} />
            </div>
          </div>
          <div aria-hidden="true" className="type-10 flex gap-1 pt-1.5 text-muted-foreground">
            {months.map((_, month) => (
              <span key={month} className="min-w-0 flex-1 text-center">
                {monthName(month)}
                {month % 12 === 0 && <span className="block">{yearOf(month)}</span>}
              </span>
            ))}
            <span className="ml-1 min-w-0 flex-1 text-center font-semibold text-link">{next}</span>
          </div>
        </div>
      </div>
      <ChartKey
        items={[
          { label: 'Tickets that came', mark: cn('size-2.5 rounded-sm', CAME) },
          ...(past ? [] : [{ label: 'Month not finished in the data', mark: cn('size-2.5 rounded-sm', UNFINISHED) }]),
          { label: 'Prediction: the bar is the average, the line the likely range', mark: 'size-2.5 rounded-sm bg-primary' },
        ]}
      />
    </div>
  );
}

/** How likely each number of tickets is. Likely counts are filled, the others outlined. */
export function DistributionChart({ site }: { site: SiteForecast }) {
  const max = Math.max(...site.distribution.map((bar) => bar.chance));
  const height = (chance: number) => `calc((100% - 20px) * ${chance / max})`;
  return (
    <div role="img" aria-label={`Chance per number of tickets: ${site.distribution.map((bar) => `${bar.label} ${percent(bar.chance)}`).join(', ')}.`} className="flex flex-1 flex-col">
      <div className="flex min-h-32 flex-1 gap-3 border-b border-border">
        {site.distribution.map((bar) => (
          <div key={bar.label} className="relative min-w-0 flex-1">
            <span className={cn('absolute inset-x-0 mb-1 text-center text-xs tabular-nums', bar.likely ? 'font-semibold text-foreground' : 'text-muted-foreground')} style={{ bottom: height(bar.chance) }}>
              {percent(bar.chance)}
            </span>
            <span className={cn('absolute inset-x-0 bottom-0 mx-auto block max-w-16 rounded-t-md', bar.likely ? 'bg-primary' : 'border border-b-0 border-border-strong bg-muted')} style={{ height: height(bar.chance), minHeight: 2 }} />
          </div>
        ))}
      </div>
      <div className="flex gap-3 pt-1.5 text-xs tabular-nums text-muted-foreground">
        {site.distribution.map((bar) => (
          <span key={bar.label} className="min-w-0 flex-1 text-center">
            {bar.label}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Each past month: the predicted range as a band, its average as a line, and the tickets that came as a dot. A column opens the prediction of that month. */
export function BacktestChart({ tests, selected, onPick }: { tests: readonly TestedMonth[]; selected: number | null; onPick: (month: number | null) => void }) {
  const max = Math.max(...tests.map((item) => Math.max(item.high, item.tickets)));
  const at = (value: number) => `${(value / max) * 100}%`;
  return (
    <div className="flex flex-col gap-3">
      <div className="overflow-x-auto overscroll-x-contain">
        <div role="group" aria-label="Past months, choose one to see its prediction" className="flex min-w-[460px]">
          {tests.map((item) => {
            const active = selected === item.month;
            return (
              <button
                key={item.month}
                type="button"
                aria-pressed={active}
                aria-label={`${monthLabel(item.month)}: predicted ${item.low} to ${item.high}, average ${average(item.mean)}. ${item.tickets} came, ${item.inside ? 'inside' : 'outside'} the range.`}
                title={`${monthLabel(item.month)}: predicted ${item.low} to ${item.high}, ${item.tickets} came`}
                onClick={() => onPick(active ? null : item.month)}
                className={cn('flex min-w-0 flex-1 flex-col rounded-md pb-1 pt-2.5 transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary', active && 'bg-muted ring-1 ring-inset ring-primary')}
              >
                <span aria-hidden="true" className="block w-full border-b border-border pb-1.5">
                  <span className="relative mx-auto block h-36 w-6">
                    <span className={cn('absolute inset-x-0 rounded-md', BAND)} style={{ bottom: at(item.low), height: at(item.high - item.low) }} />
                    <span className="absolute inset-x-0 h-0.5 bg-primary" style={{ bottom: at(item.mean) }} />
                    <span className={cn('absolute left-1/2 -translate-x-1/2 translate-y-1/2 border-2 border-card', item.inside ? 'size-3 rounded-full bg-foreground' : 'size-3.5 rotate-45 rounded-sm bg-destructive')} style={{ bottom: at(item.tickets) }} />
                  </span>
                </span>
                <span aria-hidden="true" className="type-10 w-full pt-1.5 text-center text-muted-foreground">
                  <span className={cn('block', active && 'font-semibold text-foreground')}>{monthName(item.month)}</span>
                  <span className={cn('block tabular-nums', item.inside ? 'text-foreground' : 'font-semibold text-destructive')}>{item.tickets} came</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <ChartKey
        items={[
          { label: 'Predicted likely range', mark: cn('h-3 w-2 rounded-sm', BAND) },
          { label: 'Predicted average', mark: 'h-0.5 w-3 bg-primary' },
          { label: 'Tickets that came', mark: 'size-2 rounded-full bg-foreground' },
          { label: 'Tickets that came, outside the range', mark: 'size-2 rotate-45 rounded-sm bg-destructive' },
        ]}
      />
    </div>
  );
}

/** The five figures of a prediction. */
export function FigureStrip({ items }: { items: ReadonlyArray<{ key: string; label: ReactNode; value: string }> }) {
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border shadow-xs lg:grid-cols-5">
      {items.map((item) => (
        <div key={item.key} className="flex flex-col justify-between gap-1 bg-card px-4 py-3 last:col-span-2 lg:last:col-span-1">
          <dt className="text-xs text-muted-foreground">{item.label}</dt>
          <dd className="text-2xl font-bold tabular-nums text-foreground">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
