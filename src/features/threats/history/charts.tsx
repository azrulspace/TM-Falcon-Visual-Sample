import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { BentoCard, MeterRow } from '@/components/common/Bento';
import { cn } from '@/lib/utils';
import { changeLabel, type ChangeInterval } from './findings';

export interface ColumnItem {
  key: string;
  label: string;
  title: string;
  value: number;
  light?: boolean;
  /** Columns of one group (a year) share a label under the axis; a new group starts after a divider. */
  group?: string;
}

/** Round numbers for the value axis: 0 and up to four steps that cover `max`. */
export function axisTicks(max: number): number[] {
  const rough = max / 4;
  const power = 10 ** Math.floor(Math.log10(Math.max(rough, 1)));
  const step = [1, 2, 2.5, 5, 10].map((factor) => factor * power).find((candidate) => candidate >= rough) ?? 10 * power;
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => i * step);
}
const tickLabel = (value: number) => (value >= 1000 ? `${(value / 1000).toLocaleString('en-US', { maximumFractionDigits: 1 })}K` : value.toLocaleString('en-US'));

/**
 * Vertical bars on a value axis with dashed guide lines, 4 px rounded ends and 2 px gaps. Each
 * column is a full-height hover target with a tooltip; the highest bar carries its value so the
 * peak reads without hovering. Columns of one group (a year) share a label under the axis. With
 * `onPick` every column is a button, so the chart also works with the keyboard.
 */
export function ValueColumns({ label, items, className, barClass, unit = '', onPick, pickHint }: { label: string; items: readonly ColumnItem[]; className?: string; barClass?: string; /** Said after the value in the tooltip, for example " tickets". */ unit?: string; onPick?: (item: ColumnItem) => void; /** What a click does, in the tooltip. */ pickHint?: string }) {
  const ticks = axisTicks(Math.max(1, ...items.map((item) => item.value)));
  const top = ticks[ticks.length - 1];
  const peak = Math.max(...items.map((item) => item.value));
  const peakAt = items.findIndex((item) => item.value === peak);
  const groups = items.reduce<Array<{ name: string; size: number }>>((list, item) => {
    const name = item.group ?? '';
    if (list.length && list[list.length - 1].name === name) list[list.length - 1].size += 1;
    else list.push({ name, size: 1 });
    return list;
  }, []);
  const startsGroup = (index: number) => index > 0 && items[index].group !== undefined && items[index].group !== items[index - 1].group;
  const Column = onPick ? 'button' : 'div';
  return (
    <div role={onPick ? 'group' : 'img'} aria-label={onPick ? label : `${label}: ${items.map((item) => `${item.title} ${item.value.toLocaleString('en-US')}`).join(', ')}`} className="flex gap-2">
      <div aria-hidden="true" className={cn('relative w-8 shrink-0', className)}>
        {ticks.map((tick) => (
          <span key={tick} className="type-10 absolute right-0 translate-y-1/2 tabular-nums text-muted-foreground" style={{ bottom: `${(tick / top) * 100}%` }}>
            {tickLabel(tick)}
          </span>
        ))}
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className={cn('relative flex items-end gap-0.5 border-b border-border-strong', className)}>
          {ticks.slice(1).map((tick) => (
            <span key={tick} aria-hidden="true" className="pointer-events-none absolute inset-x-0 border-t border-dashed border-border" style={{ bottom: `${(tick / top) * 100}%` }} />
          ))}
          {items.map((item, index) => (
            <Column
              key={item.key}
              {...(onPick && { type: 'button' as const, onClick: () => onPick(item), 'aria-label': `${item.title}, ${item.value.toLocaleString('en-US')}${unit}${item.light ? ', not complete' : ''}. ${pickHint ?? ''}` })}
              className={cn('group relative flex h-full min-w-0 flex-1 flex-col items-center justify-end rounded-t-md transition-colors hover:bg-muted', onPick && 'cursor-pointer focus-visible:bg-muted focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary', startsGroup(index) && 'ml-1.5 border-l border-dashed border-border-strong pl-1.5')}
            >
              <span role="tooltip" className={cn('pointer-events-none absolute bottom-full z-10 mb-1 hidden whitespace-nowrap rounded-lg border border-border bg-popover px-2 py-1 text-left text-xs font-medium text-popover-foreground shadow-xs group-hover:block group-focus-visible:block', index < items.length * 0.1 ? 'left-0' : index >= items.length * 0.9 && 'right-0')}>
                {item.title} · {item.value.toLocaleString('en-US')}
                {unit}
                {item.light ? ' (not complete)' : ''}
                {onPick && pickHint && <span className="block font-normal text-muted-foreground">{pickHint}</span>}
              </span>
              {/* The value sits above the bar without taking its height, so the peak keeps its true size. */}
              {index === peakAt && peak > 0 && (
                <span className="type-10 absolute left-1/2 mb-1 -translate-x-1/2 font-bold tabular-nums text-foreground group-hover:hidden" style={{ bottom: `${(peak / top) * 100}%` }}>
                  {item.value.toLocaleString('en-US')}
                </span>
              )}
              <span className={cn('block w-full max-w-10 rounded-t-[4px]', item.value > 0 ? 'bg-primary' : 'bg-border-strong', item.light && 'opacity-40', barClass)} style={{ height: item.value > 0 ? `${(item.value / top) * 100}%` : 2 }} />
            </Column>
          ))}
        </div>
        <div aria-hidden="true" className="flex gap-0.5 pt-1.5">
          {items.map((item, index) => (
            <span key={item.key} className={cn('type-10 min-w-0 flex-1 whitespace-nowrap text-center text-muted-foreground', startsGroup(index) && 'ml-1.5 pl-1.5')}>
              {item.label}
            </span>
          ))}
        </div>
        {groups.length > 1 && (
          <div aria-hidden="true" className="flex gap-1.5 pt-2">
            {groups.map((group) => (
              <span key={group.name} className="flex flex-col gap-1 text-xs font-semibold text-foreground" style={{ flex: group.size }}>
                <span className="block h-0.5 rounded-full bg-border-strong" />
                {group.name}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/** Horizontal meters with a label, the share and the count. `other` draws a thin bar to compare with. */
export function ShareBars({ rows, highlight = true, className }: { rows: ReadonlyArray<{ label: string; count: number; percent: number; other?: number }>; highlight?: boolean; className?: string }) {
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  const share = (count: number) => (total ? (count / total) * 100 : 0);
  const max = Math.max(1, ...rows.map((row) => Math.max(share(row.count), row.other ?? 0)));
  const top = Math.max(...rows.map((row) => row.count));
  return (
    <ul className={cn('flex flex-col gap-3', className)}>
      {rows.map((row) => (
        <MeterRow
          key={row.label}
          label={row.label}
          value={row.count > 0 && row.percent === 0 ? '<1%' : `${row.percent}%`}
          count={row.count.toLocaleString('en-US')}
          share={(share(row.count) / max) * 100}
          compare={row.other !== undefined ? (row.other / max) * 100 : undefined}
          strong={highlight && row.count === top && top > 0}
        />
      ))}
    </ul>
  );
}

/** A table cell bar with its count, longest bar first. */
export function CountBar({ value, max }: { value: number; max: number }) {
  return (
    <span className="flex items-center gap-3">
      <span aria-hidden="true" className="block h-2 w-full max-w-60 overflow-hidden rounded-full bg-border">
        <span className="block h-full rounded-full bg-primary" style={{ width: `${(value / max) * 100}%`, minWidth: 3 }} />
      </span>
      <span className="w-12 shrink-0 text-right font-semibold tabular-nums text-foreground">{value.toLocaleString('en-US')}</span>
    </span>
  );
}

/** Changes in percent with their 95% intervals around a dashed "no change" line, as a small forest plot. */
export function IntervalPlot({ rows, caption }: { rows: readonly ChangeInterval[]; caption: string }) {
  const low = Math.min(...rows.map((row) => row.from), 0);
  const high = Math.max(...rows.map((row) => row.to), 0);
  const at = (value: number) => `${((value - low) / (high - low)) * 100}%`;
  return (
    <figure className="flex flex-col gap-3 text-xs">
      <div className="grid grid-cols-[minmax(7rem,9rem)_minmax(0,1fr)_3rem_5.5rem] items-center gap-x-3">
        <span className="pb-1 font-semibold text-muted-foreground">Condition</span>
        <span />
        <span className="pb-1 text-right font-semibold text-muted-foreground">Change</span>
        <span className="pb-1 text-right font-semibold text-muted-foreground">95% interval</span>
        {rows.map((row) => (
          <div key={row.label} className="contents">
            <span className="flex h-8 items-center border-t border-border text-foreground">{row.label}</span>
            <span aria-hidden="true" className="relative h-8 border-t border-border">
              <span className="absolute inset-y-0 border-l border-dashed border-muted-foreground" style={{ left: at(0) }} />
              <span className="absolute top-1/2 h-1 -translate-y-1/2 rounded-full bg-border-strong" style={{ left: at(row.from), right: `calc(100% - ${at(row.to)})` }} />
              <span className="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary ring-2 ring-card" style={{ left: at(row.value) }} />
            </span>
            <span className="flex h-8 items-center justify-end border-t border-border font-semibold tabular-nums text-foreground">{changeLabel(row.value)}</span>
            <span className="flex h-8 items-center justify-end border-t border-border tabular-nums text-muted-foreground">
              {changeLabel(row.from)} to {changeLabel(row.to)}
            </span>
          </div>
        ))}
      </div>
      <figcaption className="flex flex-wrap items-center gap-x-4 gap-y-1 text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span aria-hidden="true" className="size-2 rounded-full bg-primary" />
          Estimate
        </span>
        <span className="flex items-center gap-1.5">
          <span aria-hidden="true" className="h-1 w-4 rounded-full bg-border-strong" />
          95% interval
        </span>
        <span className="flex items-center gap-1.5">
          <span aria-hidden="true" className="h-3 border-l border-dashed border-muted-foreground" />
          No change
        </span>
        <span className="basis-full">{caption}</span>
      </figcaption>
    </figure>
  );
}

/** The card of one chart or table: title, what it shows, content and source (a bento card). */
export function TicketCard({ title, description, info, icon, source, action, children, className, flush = false }: { title: string; description: ReactNode; info?: ReactNode; icon?: LucideIcon; source: string; action?: ReactNode; children: ReactNode; className?: string; flush?: boolean }) {
  return (
    <BentoCard title={title} description={description} info={info} icon={icon} source={source} action={action} className={className} flush={flush}>
      {children}
    </BentoCard>
  );
}
