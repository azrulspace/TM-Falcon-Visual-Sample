import { useState } from 'react';
import { CircleSlash, Lightbulb, PanelRightOpen, ScanSearch, SearchX } from 'lucide-react';
import { BENTO_PANEL, BENTO_SHELL } from '@/components/common/Bento';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';
import { READ_WITH_CARE } from '../findings';
import { END_SENTENCE } from './range';
import { PATTERN_CFG, type PatternResult } from './patterns';
import type { HistoryQuery } from './query';

/** Show in charts: lists what it will set first, and changes the view only on Show. */
export function ShowInCharts({ changes, onApply, label = 'Show in charts' }: { changes: readonly string[]; onApply: () => void; label?: string }) {
  const { isTablet } = useUiMode();
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={<Button size="sm" className={cn('gap-1.5 font-semibold', isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs')} />}>
        <ScanSearch className="size-3.5" />
        {label}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 border border-border p-3 text-xs">
        <p className="font-semibold text-foreground">The charts will change to</p>
        <ul className="mt-2 flex flex-col gap-1 text-foreground">
          {changes.map((line) => (
            <li key={line} className="flex gap-2">
              <span aria-hidden="true" className="mt-1.5 size-1 shrink-0 rounded-full bg-primary" />
              {line}
            </li>
          ))}
        </ul>
        <p className="mt-2 text-muted-foreground">Return to my view brings back what you had.</p>
        <div className="mt-3 flex justify-end gap-2">
          <Button variant="outline" size="sm" className="h-8 px-3 text-xs" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button
            size="sm"
            className="h-8 px-3 text-xs font-semibold"
            onClick={() => {
              setOpen(false);
              onApply();
            }}
          >
            Show
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** The one finding of the view, above the charts, or why there is none. */
export function FindingBar({ result, onApply, onFindings, onClearAll }: { result: PatternResult; onApply: (query: HistoryQuery) => void; onFindings: () => void; onClearAll: () => void }) {
  const { isTablet } = useUiMode();
  const { state, top, count } = result;
  const icon = state === 'found' ? Lightbulb : state === 'empty' ? SearchX : CircleSlash;
  const Icon = icon;
  const text =
    state === 'found'
      ? top!.sentence
      : state === 'empty'
        ? 'No tickets match this view. Remove a filter or clear the selection.'
        : state === 'few'
          ? `${count} ${count === 1 ? 'ticket' : 'tickets'}: too few to point out a pattern (at least ${PATTERN_CFG.minTickets}). The charts and records below still show them.`
          : `${count.toLocaleString('en-US')} tickets, and nothing stands out: no group passes the thresholds agreed for a finding.`;
  return (
    <section aria-label="Finding" aria-live="polite" className={BENTO_SHELL}>
      <div className={cn(BENTO_PANEL, 'flex-row flex-wrap items-center gap-3 p-3 sm:flex-nowrap')}>
        <span aria-hidden="true" className={cn('flex size-8 shrink-0 items-center justify-center rounded-lg border', state === 'found' ? 'border-status-info-border bg-status-info-tint text-status-info' : 'border-border bg-muted text-muted-foreground')}>
          <Icon className="size-4" strokeWidth={1.75} />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <p className={cn('text-sm', state === 'found' ? 'font-semibold text-foreground' : 'text-muted-foreground')}>{text}</p>
          {top?.caveat && <p className="text-xs text-muted-foreground">{top.caveat}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {state === 'empty' ? (
            <Button variant="outline" size="sm" className={isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs'} onClick={onClearAll}>
              Clear filters and selection
            </Button>
          ) : (
            <Button variant="outline" size="sm" className={cn('gap-1.5', isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs')} onClick={onFindings}>
              <PanelRightOpen className="size-3.5" />
              {result.others.length > 0 ? `All findings (${result.others.length + 1})` : 'How it is counted'}
            </Button>
          )}
          {top && <ShowInCharts changes={top.changes} onApply={() => onApply(top.apply)} />}
        </div>
      </div>
    </section>
  );
}

/** The numbers behind the finding, the other findings, and what the data can and cannot say. */
export function FindingsSheet({
  open,
  onOpenChange,
  result,
  facts,
  onApply,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  result: PatternResult;
  facts: Array<{ label: string; value: string }>;
  onApply: (query: HistoryQuery) => void;
}) {
  const { isTablet } = useUiMode();
  const apply = (query: HistoryQuery) => {
    onOpenChange(false);
    onApply(query);
  };
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side={isTablet ? 'bottom' : 'right'} className={cn('flex flex-col gap-0 overflow-y-auto p-0', isTablet ? 'max-h-[85vh]' : 'w-[440px] sm:max-w-[440px]')}>
        <SheetHeader className="border-b border-border px-5 py-4">
          <SheetTitle className="text-sm font-semibold text-foreground">Findings in this view</SheetTitle>
          <SheetDescription className="text-xs text-muted-foreground">The numbers behind each finding, the other findings, and what this data can and cannot say.</SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-5 px-5 py-4 text-xs">
          <Block title="This view">
            <Facts rows={facts} />
          </Block>
          {result.top && (
            <Block title="Shown above the charts">
              <p className="text-sm font-semibold text-foreground">{result.top.sentence}</p>
              <Facts rows={result.top.evidence} />
              {result.top.caveat && <p className="text-muted-foreground">{result.top.caveat}</p>}
            </Block>
          )}
          {result.others.length > 0 && (
            <Block title={`Other findings (${result.others.length})`}>
              <ul className="flex flex-col gap-3">
                {result.others.map((pattern) => (
                  <li key={pattern.id} className="flex flex-col gap-2 rounded-lg border border-border bg-card p-3">
                    <p className="font-medium text-foreground">{pattern.sentence}</p>
                    <Facts rows={pattern.evidence} />
                    {pattern.caveat && <p className="text-muted-foreground">{pattern.caveat}</p>}
                    <div className="flex justify-end">
                      <ShowInCharts changes={pattern.changes} onApply={() => apply(pattern.apply)} />
                    </div>
                  </li>
                ))}
              </ul>
            </Block>
          )}
          <Block title="About this data">
            <ul className="flex list-disc flex-col gap-1.5 pl-4 text-muted-foreground">
              {/* The shared notes, with the end of the data read from the tickets rather than written in. */}
              {[...READ_WITH_CARE.filter((line) => !line.startsWith('The data stops')), END_SENTENCE].map((line) => (
                <li key={line}>{line}</li>
              ))}
              <li>Rain is sample data by state and day. Falcon will match CHIRPS v3 daily rainfall to each asset. CHIRPS has no hourly rainfall, so rain is matched by day, not by the hour of the fault.</li>
              <li>Fault rate uses sample asset coverage: in-service network assets per exchange, times the hours that match the view.</li>
              <li>A pattern needs at least {PATTERN_CFG.minTickets} tickets. The thresholds are prototype values for the joint review to agree.</li>
            </ul>
          </Block>
        </div>
      </SheetContent>
    </Sheet>
  );
}

export function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{title}</h3>
      {children}
    </section>
  );
}

export function Facts({ rows }: { rows: ReadonlyArray<{ label: string; value: string }> }) {
  return (
    <dl className="divide-y divide-border rounded-lg border border-border">
      {rows.map((row) => (
        <div key={row.label} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 px-3 py-2">
          <dt className="text-muted-foreground">{row.label}</dt>
          <dd className={cn('text-right tabular-nums text-foreground', /^\d/.test(row.value) && 'font-mono')}>{row.value.replace(/\b\d{4,}\b/g, (n) => Number(n).toLocaleString('en-US'))}</dd>
        </div>
      ))}
    </dl>
  );
}
