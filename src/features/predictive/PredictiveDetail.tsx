import { useMemo, useState, type ReactNode } from 'react';
import { BarChart3, BookOpen, CheckCircle2, Lightbulb, ListOrdered, MapPin, TrendingUp, Users, X, type LucideIcon } from 'lucide-react';
import { BentoCard, Details, IconTile, InfoTip, SourceNote } from '@/components/common/Bento';
import { SegmentedRadio } from '@/components/common/SegmentedRadio';
import { Button } from '@/components/ui/button';
import { TicketCard } from '@/features/threats/history/charts';
import { boundsOf, zoneKey, type Bounds } from '@/features/threats/hotspots/geometry';
import { HotspotsMap } from '@/features/threats/hotspots/HotspotsMap';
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
    <li className="flex items-start gap-3 rounded-lg bg-muted p-3">
      <IconTile icon={Icon} tone="neutral" className="bg-card" />
      <p className="pt-1">{children}</p>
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
        <BentoCard
          title={`${capital(period)} at ${PREDICTIVE_SITE.name}, in short`}
          icon={Lightbulb}
          description="Three things to know before you plan the work."
          className="xl:col-span-7"
          footer={<p className="text-xs text-muted-foreground">An average such as {average(site.mean)} is not a count: some {horizon}s bring {site.low} tickets, some {site.high}.</p>}
        >
          <ul className="flex flex-1 flex-col justify-between gap-2 text-xs text-muted-foreground">
            <ShortLine icon={TrendingUp}>
              Expect {strong(aboutTickets(site.mean).toLowerCase())} {ticketNoun(data, Math.max(1, Math.round(site.mean)))} {when}: on average {average(site.mean)}. In 8 {horizon}s out of 10 the count is between{' '}
              {strong(`${site.low} and ${site.high}`)}, and there is a {strong(`${percent(site.chance)} chance`)} of at least one.
            </ShortLine>
            <ShortLine icon={Users}>
              A typical ticket here cuts about {data.servicesTypical} customer services, but some cut hundreds, so the average is {data.servicesMean}. Expect about {strong(site.servicesAtRisk.toLocaleString('en-US'))} customer services at risk in all.
            </ShortLine>
            <ShortLine icon={MapPin}>
              Look first at cabinet area {areaLink(areas[0].id)} ({percent(areas[0].chance)}), {areaLink(areas[1].id)} ({percent(areas[1].chance)}) and {areaLink(areas[2].id)} ({percent(areas[2].chance)}). Choose one to see it on the map.
            </ShortLine>
          </ul>
        </BentoCard>
        <TicketCard
          title={`How many tickets ${when}`}
          icon={BarChart3}
          description={`The blue bars are the likely range, ${rangeText(site)}.`}
          info={<p>How likely each number of {data.noun} fault tickets is. Grey bars are less likely counts.</p>}
          source={TICKET_SOURCE}
          className="xl:col-span-5"
        >
          <DistributionChart site={site} />
        </TicketCard>
      </div>

      <section aria-label="Places on the map" className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card p-1.5 shadow-xs">
        <span className="flex items-center gap-1 pl-2 text-xs font-medium text-muted-foreground">
          Places on the map
          <InfoTip label="places on the map">
            <p>{mapNote}</p>
          </InfoTip>
        </span>
        <SegmentedRadio label="Places on the map" options={LEVELS} value={level} onChange={(next) => onChange({ level: next, place: null })} />
        {selected && (
          <Button variant="outline" size="sm" onClick={showAll} className={cn('ml-auto gap-1.5', isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs')}>
            <X className="size-3.5" />
            Show all places
          </Button>
        )}
      </section>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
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
        <BentoCard
          flush
          title="Where to look first"
          icon={ListOrdered}
          description={`Chance of at least one ticket ${when}.`}
          info={<p>The chance of at least one {data.noun} fault ticket {when}, highest first. {level === 'areas' && 'Places under 1% are left out. '}Choose one to see only that place on the map.</p>}
          className="max-h-[520px]"
        >
          <ul className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {places.map((place, index) => {
              const active = place.id === selected;
              return (
                <li key={place.id}>
                  <button
                    type="button"
                    aria-pressed={active}
                    onClick={() => select(level, place.id)}
                    className={cn('relative w-full px-4 py-3 transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary', active && 'bg-muted')}
                  >
                    {active && <span aria-hidden="true" className="absolute inset-y-0 left-0 w-0.5 bg-primary" />}
                    <PlaceItem place={place} rank={index + 1} top={places[0].chance} />
                  </button>
                </li>
              );
            })}
          </ul>
        </BentoCard>
      </div>

      <BentoCard flush title="Top 10 streets" icon={MapPin} description={`Most likely to get a ticket, out of ${STREETS_WITH_CABLE} streets with cable. Choose a row to see it on the map.`}>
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
              <tr key={place.id} onClick={() => select('streets', place.id)} className={cn(ROW, active && 'bg-muted')}>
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
      </BentoCard>

      <div className="mt-2 grid gap-4 xl:grid-cols-2">
        <MonthCard data={data} from={from} />
        <TicketCard
          title="Can we trust it?"
          icon={CheckCircle2}
          description="The prediction tested on past months. Choose a month to see its prediction."
          info={
            <>
              <p>For each month from Jan 2026, the prediction was made again with only the 12 months before it, then checked against the tickets that really came.</p>
              <p className="mt-2">Each column is one past month: the blue band is the predicted range, the blue line its average, and the dot the tickets that really came. A dot inside the band means the prediction was right that month.</p>
            </>
          }
          source={TICKET_SOURCE}
        >
          <p className="flex items-center gap-2 rounded-lg bg-status-online-tint px-3 py-2 text-xs text-foreground">
            <CheckCircle2 aria-hidden="true" className="size-4 shrink-0 text-status-online" />
            <span>
              The real count fell inside the predicted range in{' '}
              <strong className="font-semibold">
                {insideCount} of {tests.length}
              </strong>{' '}
              months.
            </span>
          </p>
          <BacktestChart tests={tests} selected={from} onPick={(month) => onChange({ from: month })} />
        </TicketCard>
      </div>

      <BentoCard
        title="How the prediction works"
        icon={BookOpen}
        tone="neutral"
        description={`An empirical Bayes count model. Site figures passed a backtest (${insideCount} of ${tests.length} months inside the 80% range); area and street figures are an estimate from cable exposure.`}
        footer={
          <div className="flex flex-col gap-1">
            <SourceNote>{TICKET_SOURCE}</SourceNote>
            <SourceNote>{CABLE_SOURCE}</SourceNote>
          </div>
        }
      >
        <div className="grid items-start gap-3 text-xs text-muted-foreground lg:grid-cols-2">
          <Details title="The five steps of the calculation">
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
          </Details>
          <Details title={`Limits to keep in mind (${LIMITS.length})`}>
            <ul className="flex list-disc flex-col gap-2.5 pl-4">
              {LIMITS.map((limit) => (
                <li key={limit}>{limit}</li>
              ))}
            </ul>
          </Details>
        </div>
      </BentoCard>
    </div>
  );
}
