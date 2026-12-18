import { CheckCircle2, CircleSlash, Info } from 'lucide-react';
import { SegmentedRadio } from '@/components/common/SegmentedRadio';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { TicketCard } from '@/features/threats/history/charts';
import { cn } from '@/lib/utils';
import { FigureStrip, MonthChart } from './charts';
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

/** Expected tickets, likely range, chance, services at risk and what they are based on. */
export function PredictionFigures({ data, site }: { data: PredictionData; site: SiteForecast }) {
  const period = periodName(site.horizon, site.from);
  const noun = data.noun[0].toUpperCase() + data.noun.slice(1);
  return (
    <FigureStrip
      items={[
        { key: 'expected', label: `${noun} fault tickets expected, ${period}`, value: aboutTickets(site.mean) },
        { key: 'range', label: `Likely range, 8 ${site.horizon}s in 10`, value: `${rangeText(site)} ${site.high === 1 ? 'ticket' : 'tickets'}` },
        { key: 'chance', label: 'Chance of at least one ticket', value: percent(site.chance) },
        {
          key: 'services',
          label: (
            <Tooltip>
              <TooltipTrigger render={<button type="button" className="rounded text-left underline decoration-dotted underline-offset-2 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary" />}>
                Customer services at risk, {period} (estimate)
              </TooltipTrigger>
              <TooltipContent className="max-w-64 text-xs">Expected tickets times the mean of {data.servicesMean} services a ticket. It counts mass-market services only.</TooltipContent>
            </Tooltip>
          ),
          value: site.servicesAtRisk.toLocaleString('en-US'),
        },
        { key: 'based', label: `Based on ${data.noun} tickets at ${PREDICTIVE_SITE.code}, ${monthLabel(site.basedOn.first)} to ${monthLabel(site.basedOn.last)}`, value: `${site.basedOn.tickets} tickets` },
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
          'The real counts here are per month, so a past week has none to compare with. Choose next month or next quarter.'
        ) : (
          `The ticket file ends before ${periodName(site.horizon, site.from)} is over, so there is no real count to compare with yet.`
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
        <span aria-hidden="true" className="h-1 overflow-hidden rounded-full bg-muted">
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
      description={`Each grey bar is one month's ${data.noun} fault tickets at ${PREDICTIVE_SITE.code}. The blue bar on the right is the prediction for ${period}: ${average(site.mean)} on average, and most likely ${rangeText(site)} (the blue line).`}
      source={TICKET_SOURCE}
      className={className}
    >
      <MonthChart data={data} site={site} />
    </TicketCard>
  );
}
