import { BarChart3, CheckCircle2, CircleSlash, Info, TrendingUp } from 'lucide-react';
import { MetricStrip } from '@/components/common/Bento';
import { SegmentedRadio } from '@/components/common/SegmentedRadio';
import { TicketCard } from '@/features/threats/history/charts';
import { cn } from '@/lib/utils';
import { MonthChart } from './charts';
import { PREDICTIVE_SITE, TICKET_SOURCE, type PredictionData } from './data';
import { aboutTickets, average, inPeriod, monthLabel, percent, periodName, rangeText, realCount, siteForecast, ticketNoun, type Horizon, type PlaceForecast, type RiskTone, type SiteForecast } from './model';

const HORIZON_OPTIONS: ReadonlyArray<{ value: Horizon; label: string }> = [
  { value: 'week', label: 'Next week' },
  { value: 'month', label: 'Next month' },
  { value: 'quarter', label: 'Next quarter' },
];
const TONE_DOT: Record<RiskTone, string> = { most: 'bg-destructive', several: 'bg-severity-high', one: 'bg-status-stale' };

export function HorizonSwitch({ value, onChange }: { value: Horizon; onChange: (value: Horizon) => void }) {
  return <SegmentedRadio label="How far ahead" options={HORIZON_OPTIONS} value={value} onChange={onChange} />;
}

/** Expected tickets, likely range, chance, services at risk and what they are based on, as one metrics strip. */
export function PredictionFigures({ data, site }: { data: PredictionData; site: SiteForecast }) {
  const period = periodName(site.horizon, site.from);
  const recent = data.months.slice(0, site.from ?? undefined).slice(-7);
  return (
    <MetricStrip
      title={`The prediction, ${period}`}
      description={`${data.noun[0].toUpperCase()}${data.noun.slice(1)} fault tickets at ${PREDICTIVE_SITE.code}.`}
      icon={TrendingUp}
      info={<p>The prediction uses the past fault tickets of TM. In 8 {site.horizon}s out of 10 the real number is inside the likely range.</p>}
      items={[
        { key: 'expected', label: 'Tickets expected', value: aboutTickets(site.mean), caption: `On average ${average(site.mean)}`, spark: { values: [...recent, site.mean], label: `Tickets in the last ${recent.length} months, then the prediction` } },
        { key: 'range', label: 'Likely range', value: `${rangeText(site)}`, caption: `${site.high === 1 ? 'ticket' : 'tickets'}, 8 ${site.horizon}s in 10` },
        { key: 'chance', label: 'Chance of at least one', value: percent(site.chance), caption: site.chance >= 0.5 ? 'More likely than not' : 'Less likely than not', tone: site.chance >= 0.5 ? 'warning' : 'default' },
        { key: 'services', label: 'Customer services at risk', value: site.servicesAtRisk.toLocaleString('en-US'), caption: 'Estimate, without business lines', info: <p>The expected number of tickets times {data.servicesMean}, the average number of home services one ticket cuts. Business lines are not counted.</p>, infoLabel: 'services at risk' },
        { key: 'based', label: 'Based on', value: `${site.basedOn.tickets} tickets`, caption: `${monthLabel(site.basedOn.first)} to ${monthLabel(site.basedOn.last)}` },
      ]}
    />
  );
}

/** The tickets that came after a past prediction, or why there is no count. */
export function OutcomeNote({ data, site }: { data: PredictionData; site: SiteForecast }) {
  if (site.from === null) return null;
  const real = realCount(data, site.horizon, site.from);
  const inside = real.tickets !== null && real.tickets >= site.low && real.tickets <= site.high;
  const [Icon, tone] =
    real.tickets === null
      ? [Info, 'border-border bg-muted text-muted-foreground']
      : inside
        ? [CheckCircle2, 'border-status-online-border bg-status-online-tint text-status-online']
        : [CircleSlash, 'border-status-offline-border bg-status-offline-tint text-destructive'];
  return (
    <p role="status" className={cn('flex items-start gap-2 rounded-lg border px-3 py-2 text-xs', tone)}>
      <Icon aria-hidden="true" className="mt-px size-3.5 shrink-0" />
      <span className="text-foreground">
        {real.tickets !== null ? (
          <>
            What really happened:{' '}
            <span className="font-semibold">
              {real.tickets === 0 ? 'no' : real.tickets} {ticketNoun(data, real.tickets)}
            </span>{' '}
            came {inPeriod(site.horizon, site.from)}, {inside ? 'inside' : 'outside'} the predicted range of {rangeText(site)}.
          </>
        ) : real.reason === 'weekly' ? (
          'Real numbers are known per month, not per week. Choose next month or next quarter to compare.'
        ) : (
          `${periodName(site.horizon, site.from)[0].toUpperCase()}${periodName(site.horizon, site.from).slice(1)} is not complete in the ticket data, so there is nothing to compare with yet.`
        )}
      </span>
    </p>
  );
}

/** One place: rank, risk step, chance as a bar, then what stands behind it. */
export function PlaceItem({ place, rank, top }: { place: PlaceForecast; rank: number; top: number }) {
  return (
    <span className="flex w-full gap-3 text-left text-xs">
      <span className="w-4 shrink-0 tabular-nums text-muted-foreground">{rank}</span>
      <span aria-hidden="true" className={cn('mt-1 size-2 shrink-0 rounded-full', TONE_DOT[place.tone])} />
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className={cn('truncate font-semibold text-foreground', place.level === 'areas' && 'font-mono')}>{place.id}</span>
          <span className="shrink-0 text-muted-foreground">
            <span className="font-semibold tabular-nums text-foreground">{percent(place.chance)}</span> chance
          </span>
        </span>
        <span aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-border">
          <span className={cn('block h-full rounded-full', TONE_DOT[place.tone])} style={{ width: `${(place.chance / top) * 100}%` }} />
        </span>
        <span className="text-muted-foreground">
          {place.km.toFixed(1)} km of cable · {place.points !== undefined ? `${place.points} distribution points` : `${place.street!.roadKm.toFixed(1)} km of road`}
        </span>
      </span>
    </span>
  );
}

/** The tickets of every month beside the prediction. Always for one month, so the bars compare. */
export function MonthCard({ data, from, className }: { data: PredictionData; from: number | null; className?: string }) {
  const site = siteForecast(data, 'month', from);
  const period = periodName('month', from);
  return (
    <TicketCard
      title={`Tickets by month, and ${period}`}
      icon={BarChart3}
      description={`Predicted ${average(site.mean)} on average, most likely ${rangeText(site)}.`}
      info={<p>Each grey bar is one month&apos;s {data.noun} fault tickets at {PREDICTIVE_SITE.code}. The blue bar on the right is the prediction for {period}: its height is the average, and the blue line the likely range.</p>}
      source={TICKET_SOURCE}
      className={className}
    >
      <MonthChart data={data} site={site} />
    </TicketCard>
  );
}
