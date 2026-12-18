import { useMemo, useState, type ReactNode } from 'react';
import { ListOrdered, MapPin, TrendingUp, Users, X, type LucideIcon } from 'lucide-react';
import { SegmentedRadio } from '@/components/common/SegmentedRadio';
import { Button } from '@/components/ui/button';
import { SourceLine, TicketCard } from '@/features/threats/history/charts';
import { boundsOf, zoneKey, type Bounds } from '@/features/threats/hotspots/geometry';
import { HotspotsMap } from '@/features/threats/hotspots/HotspotsMap';
import { Section } from '@/features/threats/tabs/Section';
import { ROW, TD } from '@/features/threats/tabs/table';
import { TableCard } from '@/features/threats/tabs/TableCard';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';
import { BacktestChart, DistributionChart } from './charts';
import { CABLE_KM, CABLE_SOURCE, LIMITS, PREDICTIVE_SITE, STREETS_WITH_CABLE, TICKET_SOURCE, type PredictionData } from './data';
import { aboutTickets, average, backtest, inPeriod, percent, periodName, placeForecasts, rangeText, siteForecast, ticketNoun, type PlaceLevel, type PredictiveUrlState } from './model';
import { MonthCard, OutcomeNote, PlaceItem, PredictionFigures } from './parts';
import { placeShapes } from './shapes';

const LEVELS: ReadonlyArray<{ value: PlaceLevel; label: string }> = [
  { value: 'areas', label: 'Cabinet areas' },
  { value: 'streets', label: 'Top 10 streets' },
];
/** Opens on the areas of the list. */
const VIEW = { lng: 101.4609, lat: 2.9238, zoom: 13.2 };
const RISK_KEY = [
  { label: 'Highest risk, close to the top place', mark: 'border-destructive bg-status-offline-tint' },
  { label: 'High risk, at least half its chance', mark: 'border-severity-high bg-severity-high-tint' },
  { label: 'Lower risk', mark: 'border-status-stale bg-status-stale-tint' },
];
const strong = (text: ReactNode) => <strong className="font-semibold text-foreground">{text}</strong>;
const capital = (text: string) => text[0].toUpperCase() + text.slice(1);

/** One line of the short answer, with the icon of its subject. */
function ShortLine({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <li className="flex flex-1 items-center gap-3 py-3">
      <Icon aria-hidden="true" className="size-4 shrink-0" strokeWidth={1.5} />
      <p>{children}</p>
    </li>
  );
}

/** The whole prediction of one threat: what to expect, where, how sure it is and how it works. */
export function PredictiveDetail({ data, state, onChange }: { data: PredictionData; state: PredictiveUrlState; onChange: (next: Partial<PredictiveUrlState>) => void }) {
  const { isTablet } = useUiMode();
  const { horizon, from, level } = state;
  const site = useMemo(() => siteForecast(data, horizon, from), [data, horizon, from]);
  const tests = useMemo(() => backtest(data), [data]);
  const areas = useMemo(() => placeForecasts(data, 'areas', horizon, from), [data, horizon, from]);
  const streets = useMemo(() => placeForecasts(data, 'streets', horizon, from), [data, horizon, from]);
  const places = level === 'areas' ? areas : streets;
  const selected = places.some((place) => place.id === state.place) ? state.place : null;
  const shapes = useMemo(() => placeShapes(places, selected), [places, selected]);
  const [fitTo, setFitTo] = useState<Bounds | null>(() => (selected ? boundsOf(shapes, zoneKey(level, selected)) : null));

  const showAll = () => {
    setFitTo(boundsOf(placeShapes(places, null)));
    onChange({ place: null });
  };
  const select = (nextLevel: PlaceLevel, id: string) => {
    if (level === nextLevel && selected === id) return showAll();
    setFitTo(boundsOf(placeShapes(nextLevel === 'areas' ? areas : streets, id), zoneKey(nextLevel, id)));
    onChange({ level: nextLevel, place: id });
  };
  const pickCode = (code: string) => {
    const cabinet = code.replace(/_DP\d+$/, '');
    if (areas.some((area) => area.id === cabinet)) select('areas', cabinet);
  };

  const period = periodName(horizon, from);
  const when = inPeriod(horizon, from);
  const insideCount = tests.filter((item) => item.inside).length;
  const areaLink = (id: string) => (
    <button type="button" onClick={() => select('areas', id)} className="rounded font-mono font-semibold text-link hover:text-link-hover hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary">
      {id}
    </button>
  );
  const mapNote =
    level === 'streets'
      ? 'The map colours the cabinet areas each street crosses, because a ticket carries a cabinet, not a GPS point.'
      : from !== null
        ? `The map colours each cabinet area by its chance of ${data.withArticle} fault ticket. A past month splits the site by cable only: the area history of that day is not in this copy.`
        : `The map colours each cabinet area by its chance of ${data.withArticle} fault ticket. More cable means more risk${data.areaChance ? ', and past tickets in the area raise it' : ''}. Areas under 1% are left out.`;

  return (
    <div className="flex flex-col gap-4">
      <OutcomeNote data={data} site={site} />
      <PredictionFigures data={data} site={site} />

      <div className="grid gap-4 xl:grid-cols-12">
        <section aria-label="In short" className="flex flex-col rounded-xl border border-border bg-card px-5 pb-4 pt-5 text-sm text-muted-foreground shadow-xs xl:col-span-7">
          <h2 className="font-semibold text-foreground">
            {capital(period)} at {PREDICTIVE_SITE.name}, in short
          </h2>
          <ul className="flex flex-1 flex-col divide-y divide-border">
            <ShortLine icon={TrendingUp}>
              Expect {strong(aboutTickets(site.mean).toLowerCase())} {ticketNoun(data, Math.max(1, Math.round(site.mean)))} {when}: on average {average(site.mean)}. In 8 {horizon}s out of 10 the count is between{' '}
              {strong(`${site.low} and ${site.high}`)}, and there is a {strong(`${percent(site.chance)} chance`)} of at least one.
            </ShortLine>
            <ShortLine icon={Users}>
              A typical ticket here cuts about {data.servicesTypical} customer services, but some cut hundreds, so the average is {data.servicesMean}. Expect about {site.servicesAtRisk.toLocaleString('en-US')} customer services at risk in all.
            </ShortLine>
            <ShortLine icon={MapPin}>
              Look first at cabinet area {areaLink(areas[0].id)} ({percent(areas[0].chance)}), {areaLink(areas[1].id)} ({percent(areas[1].chance)}) and {areaLink(areas[2].id)} ({percent(areas[2].chance)}). Choose one to see it on the map.
            </ShortLine>
          </ul>
          <p className="border-t border-border pt-3 text-xs">
            An average such as {average(site.mean)} is not a count: some {horizon}s bring {site.low} tickets, some {site.high}. It is what the {horizon}s average out to.
          </p>
        </section>
        <TicketCard
          title={`How many tickets ${when}`}
          description={`How likely each number of ${data.noun} fault tickets is. The blue bars are the likely range, ${rangeText(site)}; grey bars are less likely.`}
          source={TICKET_SOURCE}
          className="xl:col-span-5"
        >
          <DistributionChart site={site} />
        </TicketCard>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
        <SegmentedRadio label="Places on the map" options={LEVELS} value={level} onChange={(next) => onChange({ level: next, place: null })} />
        <p className="min-w-0 flex-1 basis-80 text-xs text-muted-foreground">{mapNote}</p>
        {selected && (
          <Button variant="outline" size="sm" onClick={showAll} className={cn('gap-1.5', isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs')}>
            <X className="size-3.5" />
            Show all places
          </Button>
        )}
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <HotspotsMap
          shapes={shapes}
          fitTo={fitTo}
          onPickCode={pickCode}
          initialView={VIEW}
          legend={
            <>
              <p className="font-semibold text-foreground">Where a ticket is most likely</p>
              <ul className="flex flex-col gap-1.5 text-foreground">
                {RISK_KEY.map((entry) => (
                  <li key={entry.label} className="flex items-center gap-2">
                    <span aria-hidden="true" className={cn('size-3 shrink-0 rounded-full border-2', entry.mark)} />
                    {entry.label}
                  </li>
                ))}
              </ul>
              <p className="text-muted-foreground">Stronger colour: more tickets expected</p>
            </>
          }
        />
        <section aria-label="Where to look first" className="flex max-h-[520px] flex-col overflow-hidden rounded-xl border border-border bg-card shadow-xs">
          <div className="flex flex-col gap-1 border-b border-border px-4 py-3">
            <h2 className="text-sm font-semibold text-foreground">Where to look first</h2>
            <p className="text-xs text-muted-foreground">
              The chance of at least one {data.noun} fault ticket {when}, highest first. {level === 'areas' && 'Places under 1% are left out. '}Choose one to see only that place on the map.
            </p>
          </div>
          <ul className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {places.map((place, index) => {
              const active = place.id === selected;
              return (
                <li key={place.id}>
                  <button
                    type="button"
                    aria-pressed={active}
                    onClick={() => select(level, place.id)}
                    className={cn('relative w-full px-4 py-2.5 hover:bg-muted focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary', active && 'bg-muted')}
                  >
                    {active && <span aria-hidden="true" className="absolute inset-y-0 left-0 w-0.5 bg-primary" />}
                    <PlaceItem place={place} rank={index + 1} top={places[0].chance} />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      </div>

      <Section title="Top 10 streets" icon={ListOrdered} meta={<p className="text-right text-xs text-muted-foreground">Most likely to get a ticket, out of {STREETS_WITH_CABLE} streets with cable. Choose a row to see it on the map.</p>}>
        <TableCard
          framed={false}
          label="Top 10 streets"
          minWidth="min-w-[920px]"
          heads={[
            { label: '#' },
            { label: 'Street' },
            { label: 'Road', align: 'right' },
            { label: 'Cable, all lines', align: 'right' },
            { label: 'Cabinet areas it crosses' },
            { label: `Chance of a ticket, ${period}`, align: 'right' },
            { label: 'Chance within a year', align: 'right' },
          ]}
        >
          {streets.map((place, index) => {
            const active = level === 'streets' && place.id === selected;
            const street = place.street!;
            return (
              <tr key={place.id} onClick={() => select('streets', place.id)} className={cn(ROW, 'h-11', active && 'bg-muted')}>
                <td className={cn(TD, 'relative w-10 tabular-nums text-muted-foreground')}>
                  {active && <span aria-hidden="true" className="absolute inset-y-0 left-0 w-0.5 bg-primary" />}
                  {index + 1}
                </td>
                <td className={TD}>
                  <button
                    type="button"
                    aria-pressed={active}
                    onClick={(event) => {
                      event.stopPropagation();
                      select('streets', place.id);
                    }}
                    className="rounded font-semibold text-foreground hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary"
                  >
                    {place.id}
                  </button>
                </td>
                <td className={cn(TD, 'text-right tabular-nums')}>{street.roadKm.toFixed(1)} km</td>
                <td className={cn(TD, 'text-right tabular-nums')}>{street.cableKm.toFixed(1)} km</td>
                <td className={cn(TD, 'font-mono text-muted-foreground')}>
                  {street.areas.join(', ')}
                  {street.moreAreas && <span className="font-sans"> and more</span>}
                </td>
                <td className={cn(TD, 'text-right font-semibold tabular-nums text-foreground')}>{percent(place.chance)}</td>
                <td className={cn(TD, 'text-right tabular-nums')}>{percent(place.year)}</td>
              </tr>
            );
          })}
        </TableCard>
      </Section>

      <div className="mt-2 grid gap-4 xl:grid-cols-2">
        <MonthCard data={data} from={from} />
        <TicketCard
          title="Can we trust it? The prediction tested on past months"
          description="For each month from Jan 2026, the prediction was made again with only the 12 months before it, then checked against the tickets that really came."
          source={TICKET_SOURCE}
        >
          <div className="flex flex-col gap-2 text-xs text-muted-foreground">
            <p className="text-sm text-foreground">
              The real count fell inside the predicted range in{' '}
              <strong className="font-semibold">
                {insideCount} of {tests.length}
              </strong>{' '}
              months.
            </p>
            <p>
              Each column is one past month. Before the month began, the prediction gave a range: the blue band, with its average as the blue line. The dot is how many tickets really came. A dot inside the band means the prediction was right that
              month.
            </p>
          </div>
          <BacktestChart tests={tests} selected={from} onPick={(month) => onChange({ from: month })} />
        </TicketCard>
      </div>

      <section aria-label="How the prediction works" className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5 text-xs text-muted-foreground shadow-xs">
        <div className="flex flex-col gap-1">
          <h2 className="text-sm font-semibold text-foreground">How the prediction works</h2>
          <p>
            An empirical Bayes count model. Site figures passed a backtest ({insideCount} of {tests.length} months inside the 80% range). Area and street figures are an estimate from cable exposure: no test proves them yet.
          </p>
        </div>
        <div className="grid gap-x-8 gap-y-5 lg:grid-cols-2">
          <ol className="flex list-decimal flex-col gap-2.5 pl-4">
            <li>
              {strong('Site rate.')} Every exchange&apos;s {data.noun} tickets in the last 12 months give a Gamma prior. The site&apos;s own {site.basedOn.tickets} tickets update it. The prior weighs less than one month of data, so the site&apos;s own
              history decides the prediction.
            </li>
            <li>
              {strong('Split by cable.')} Each cabinet area takes the site rate by its share of the {CABLE_KM} km of distribution cable (FDCBL) in the areas. Cable length counts every line: where several cables run side by side along one road, each
              one counts, because each can be damaged. So a street&apos;s cable is often longer than the street.
            </li>
            <li>
              {strong('Area history.')} {data.areaHistory}
            </li>
            <li>
              {strong('Count prediction.')} A negative binomial gives the expected count, the 80% range and the chance of at least one. A street takes its cabinet areas&apos; rates by its cable in each.
            </li>
            <li>
              {strong('Impact.')} Services cut is the expected tickets times the site&apos;s mean of {data.servicesMean} services a ticket (TM&apos;s #MASS). The distribution points at risk are the FDPs under each cabinet.
            </li>
          </ol>
          <div className="flex flex-col gap-2.5 lg:border-l lg:border-border lg:pl-8">
            <h3 className="font-semibold text-foreground">Limits</h3>
            <ul className="flex list-disc flex-col gap-2.5 pl-4">
              {LIMITS.map((limit) => (
                <li key={limit}>{limit}</li>
              ))}
            </ul>
          </div>
        </div>
        <div className="flex flex-col gap-1 border-t border-border pt-3">
          <SourceLine>{TICKET_SOURCE}</SourceLine>
          <SourceLine>{CABLE_SOURCE}</SourceLine>
        </div>
      </section>
    </div>
  );
}
