import { Fragment, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronDown, ChevronRight, MapPinned } from 'lucide-react';
import { BentoCard } from '@/components/common/Bento';
import { Button } from '@/components/ui/button';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';
import { TD, TH } from '../../tabs/table';
import { dateLabel, hoursLabel } from '../summary';
import { formatValue, PLACE_NOUN, rainOf, recordsOf, type PlaceLevel, type RankRow } from './aggregate';
import { hourLabel, type HistoryQuery, type Selection } from './query';
import { rainLabel } from './weather';
import { SamplePill } from './parts';
import { ListOrdered } from 'lucide-react';

const PAGE = 15;
const RECORDS = 10;

/**
 * The ranked places one level below the filter. A row opens its ticket records in place; "Go into"
 * moves the view one level down (state, exchange, element) and "Open in map" goes to Hotspots.
 */
export function RankedTable({
  rows,
  level,
  query,
  selection,
  unit,
  trail,
  baseline,
  mapLink,
  onDrill,
}: {
  rows: readonly RankRow[];
  level: PlaceLevel;
  query: HistoryQuery;
  selection: Selection;
  unit: string;
  trail: Array<{ label: string; go?: () => void }>;
  baseline: { label: string; value: number | null } | null;
  mapLink: (key: string) => string;
  onDrill: (key: string) => void;
}) {
  const { isTablet } = useUiMode();
  const [open, setOpen] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const [more, setMore] = useState(false);
  const shown = all ? rows : rows.slice(0, PAGE);
  const max = Math.max(1, ...rows.map((r) => r.value ?? 0));
  const noun = PLACE_NOUN[level];
  const counted = query.measure === 'count';
  const comparable = baseline && baseline.value && (query.measure === 'rate' || query.measure === 'restore');
  const control = isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs';

  return (
    <BentoCard
      flush
      title={`${noun}s ranked by ${unit}`}
      icon={ListOrdered}
      description="Open a row to see its ticket records. Go into a row to look one level down."
      action={rows.some((r) => r.sample) ? <SamplePill /> : undefined}
      source="TM NTT FIBER 2025 and 2026: exchange, NE ID and alarm start time"
    >
      <nav aria-label="Place trail" className="flex flex-wrap items-center gap-1.5 border-b border-border px-4 py-2.5 text-xs">
        {trail.map((step, index) => (
          <span key={step.label} className="flex items-center gap-1.5">
            {index > 0 && <ChevronRight aria-hidden="true" className="size-3 text-muted-foreground" />}
            {step.go ? (
              <button type="button" onClick={step.go} className="font-medium text-link hover:text-link-hover hover:underline focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary">
                {step.label}
              </button>
            ) : (
              <span className={cn('font-semibold text-foreground', index > 1 && 'font-mono')}>{step.label}</span>
            )}
          </span>
        ))}
      </nav>
      {rows.length === 0 ? (
        <p className="px-4 py-8 text-center text-xs text-muted-foreground">No tickets match this view.</p>
      ) : (
        <div className="overflow-x-auto">
          <table aria-label={`${noun}s ranked by ${unit}`} className="w-full min-w-[760px] border-collapse text-xs">
            <thead className="border-b border-border-strong bg-accent">
              <tr>
                <th scope="col" className={cn(TH, 'w-10 px-2')}><span className="sr-only">Open records</span></th>
                <th scope="col" className={cn(TH, 'w-12 px-2')}>Rank</th>
                <th scope="col" className={TH}>{noun}</th>
                <th scope="col" className={cn(TH, 'w-[28%]')}>{unit[0].toUpperCase() + unit.slice(1)}</th>
                {!counted && <th scope="col" className={cn(TH, 'text-right')}>Tickets</th>}
                <th scope="col" className={cn(TH, 'text-right')}>Share</th>
                {comparable && <th scope="col" className={cn(TH, 'text-right')}>vs {baseline!.label}</th>}
                <th scope="col" className={cn(TH, 'text-right')}><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {shown.map((row, index) => {
                const expanded = open === row.key;
                const records = expanded ? recordsOf(query, selection, row.key) : [];
                return (
                  <Fragment key={row.key}>
                    <tr className={cn('group h-12 transition-colors hover:bg-muted', expanded && 'bg-muted')}>
                      <td className="px-2 align-middle">
                        <button
                          type="button"
                          aria-expanded={expanded}
                          aria-label={`${expanded ? 'Hide' : 'Show'} the tickets of ${row.label}`}
                          onClick={() => {
                            setOpen(expanded ? null : row.key);
                            setMore(false);
                          }}
                          className={cn('flex items-center justify-center rounded-md text-muted-foreground hover:bg-card hover:text-foreground focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary', isTablet ? 'size-11' : 'size-7')}
                        >
                          <ChevronDown className={cn('size-3.5 transition-transform', !expanded && '-rotate-90')} />
                        </button>
                      </td>
                      <td className={cn(TD, 'px-2 font-mono tabular-nums text-muted-foreground')}>{index + 1}</td>
                      <td className={TD}>
                        <span className={cn('font-semibold text-foreground', level !== 'state' && 'font-mono')}>{row.label}</span>
                        {row.note && <span className="ml-2 text-muted-foreground">{row.note}</span>}
                      </td>
                      <td className={TD}>
                        <span className="flex items-center gap-2">
                          <span className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                            <span className="block h-full rounded-full bg-primary" style={{ width: `${((row.value ?? 0) / max) * 100}%` }} />
                          </span>
                          <span className="w-16 text-right font-mono tabular-nums text-foreground">{formatValue(row.value, query.measure)}</span>
                        </span>
                      </td>
                      {!counted && <td className={cn(TD, 'text-right font-mono tabular-nums')}>{row.count.toLocaleString('en-US')}</td>}
                      <td className={cn(TD, 'text-right font-mono tabular-nums text-muted-foreground')}>{row.share < 1 ? '<1' : Math.round(row.share)}%</td>
                      {comparable && (
                        <td className={cn(TD, 'text-right font-mono tabular-nums', row.value !== null && row.value > baseline!.value! * 1.3 ? 'font-semibold text-status-warning' : 'text-muted-foreground')}>
                          {row.value === null ? 'n/a' : `${(row.value / baseline!.value!).toFixed(1)}×`}
                        </td>
                      )}
                      <td className={cn(TD, 'text-right')}>
                        <span className="inline-flex items-center gap-1">
                          {level !== 'element' && row.key !== 'none' && (
                            <Button variant="ghost" size="sm" className={cn('gap-1.5', control)} onClick={() => onDrill(row.key)} aria-label={`Go into ${row.label}`}>
                              Go into
                              <ArrowRight className="size-3.5" />
                            </Button>
                          )}
                          <Link to={mapLink(row.key)} aria-label={`Open ${row.label} in the map`} className={cn('inline-flex items-center gap-1.5 rounded-md font-medium text-link hover:bg-muted hover:text-link-hover focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary', control)}>
                            <MapPinned className="size-3.5" />
                            Map
                          </Link>
                        </span>
                      </td>
                    </tr>
                    {expanded && (
                      <tr className="bg-muted">
                        <td colSpan={8 - (comparable ? 0 : 1) - (counted ? 1 : 0)} className="px-4 pb-4 pt-1">
                          <Records records={more ? records : records.slice(0, RECORDS)} window={query.window} total={records.length} />
                          {records.length > RECORDS && (
                            <Button variant="link" size="sm" className="mt-1 h-8 px-0 text-xs" onClick={() => setMore(!more)}>
                              {more ? 'Show fewer' : `Show all ${records.length} tickets`}
                            </Button>
                          )}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {rows.length > PAGE && (
        <div className="flex items-center justify-between gap-2 border-t border-border px-4 py-2 text-xs text-muted-foreground">
          <span>
            Showing {shown.length} of {rows.length} {noun.toLowerCase()}s
          </span>
          <Button variant="outline" size="sm" className={control} onClick={() => setAll(!all)}>
            {all ? `Show top ${PAGE}` : `Show all ${rows.length}`}
          </Button>
        </div>
      )}
    </BentoCard>
  );
}

/** The ticket records of one row, newest first, with the rain matched to each. */
function Records({ records, window, total }: { records: ReturnType<typeof recordsOf>; window: HistoryQuery['window']; total: number }) {
  return (
    <div className="overflow-hidden rounded-lg border border-border bg-card">
      <table aria-label={`${total} ticket records`} className="w-full border-collapse text-xs">
        <thead className="border-b border-border bg-accent">
          <tr>
            {['Alarm', 'Network element', 'Cabinet', 'Restore', 'Services cut', 'Cable', `Rain (${window === 'day' ? 'whole day' : 'same hour'})`, 'Record'].map((head) => (
              <th key={head} scope="col" className="h-8 px-3 text-left font-medium text-muted-foreground">
                {head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {records.map((t, i) => (
            <tr key={`${t.date}-${t.hour}-${t.element}-${i}`} className="h-9">
              <td className="px-3 font-mono tabular-nums">
                {dateLabel(t.date)}, {hourLabel(t.hour)}
              </td>
              <td className="px-3 font-mono">{t.element ?? 'None'}</td>
              <td className="px-3 font-mono text-muted-foreground">{t.cabinet ?? 'None'}</td>
              <td className={cn('px-3 font-mono tabular-nums', t.restoreHours > 24 && 'font-semibold text-status-warning')}>{hoursLabel(t.restoreHours)}</td>
              <td className="px-3 font-mono tabular-nums">{t.services.toLocaleString('en-US')}</td>
              <td className="px-3">{t.placement}</td>
              <td className="px-3">{rainLabel(rainOf(t, window))}</td>
              <td className="px-3 text-muted-foreground">{t.sample ? 'Sample' : 'Staging'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
