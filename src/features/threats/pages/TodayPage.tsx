import { useMemo, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CalendarDays, CheckCircle2, ChevronRight, CircleAlert, Eye, ListChecks, MapPinned, Megaphone, Search, TrendingUp, TriangleAlert, Wrench, X, type LucideIcon } from 'lucide-react';
import { BentoCard, IconTile } from '@/components/common/Bento';
import { PriorityBadge } from '@/components/common/PriorityBadge';
import { RelativeTime } from '@/components/common/RelativeTime';
import { Button, buttonVariants } from '@/components/ui/button';
import type { FalconEvent } from '@/data/events';
import { effectivePriority } from '@/data/eventSelectors';
import { LineMap, type MapPoint } from '@/features/assets/LineMap';
import { readImageryToken } from '@/features/assets/palette';
import { useCableLines } from '@/features/deterrent/PlaceCard';
import { ANIMAL_HOME } from '@/features/preventive/paths';
import { aboutTickets, percent, placeForecasts, predictionOf, predictivePath, siteForecast } from '@/features/predictive/model';
import { calendarDate } from '@/features/threats/calendarDate';
import { CameraCard } from '@/features/threats/CameraCard';
import { cameraEventsSince, latestByCamera, placeOfCamera } from '@/features/threats/cameras';
import { canThreat, threatPath } from '@/features/threats/rules';
import { ThreatPageBar, type CameFrom } from '@/features/threats/ThreatPageBar';
import { allPending, animalReports, EVENTS_PATH, REPORTS_PATH, TODAY_CFG, WORK_KINDS, workPlaces, type PlannedItem, type PlannedKind, type TodayRow, type WorkItem, type WorkKind, type WorkTone } from '@/features/threats/today';
import { useUiMode } from '@/hooks/useUiMode';
import { getServerNow } from '@/lib/dateTime';
import type { UserRole } from '@/lib/permissions';
import { cn } from '@/lib/utils';
import type { DeviceWithRelations } from '@/types/devices';

const ROW = 'group flex min-h-11 items-center gap-3 rounded-md px-2.5 py-2 transition-colors hover:bg-muted focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary';
const FOCUS = 'focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary';
const BACK: CameFrom = { from: { label: 'Needs action', to: ANIMAL_HOME } };
const ICONS: Record<WorkTone, LucideIcon> = { critical: CircleAlert, warning: TriangleAlert, info: Wrench };
const NUMBER: Record<WorkTone, string> = { critical: 'text-destructive', warning: 'text-status-warning', info: 'text-status-info' };

/** The meaning of the circle colours, the same as the icons of the list. */
const LEGEND: ReadonlyArray<{ tone: WorkTone | 'planned'; token: string; dot: string; label: string }> = [
  { tone: 'critical', token: '--status-offline', dot: 'bg-status-offline', label: 'Late or serious' },
  { tone: 'warning', token: '--status-warning', dot: 'bg-status-warning', label: 'Waits for a decision or visit' },
  { tone: 'info', token: '--status-info', dot: 'bg-status-info', label: 'Being repaired' },
  { tone: 'planned', token: '--category-slate', dot: 'bg-category-slate', label: 'Planned visit' },
];

interface TodayWork {
  items: WorkItem[];
  rows: TodayRow[];
  planned: PlannedItem[];
}

/**
 * Needs action: the first page of Animal and rodent, made to monitor from. The counts filter the page,
 * the map shows where the work is, and the list beside it holds the records themselves. Under them stand
 * the planned field visits, the camera, what people reported and the areas to look at first.
 */
export function TodayPage({ role, work, events, cameras, site, actions }: { role: UserRole; work: TodayWork; events: FalconEvent[]; cameras: DeviceWithRelations[]; site: string; actions?: ReactNode }) {
  const seesEvents = canThreat(role, 'animal', 'events.view');
  const seesPlans = canThreat(role, 'animal', 'preventive.view') || canThreat(role, 'animal', 'deterrent.view');
  const seesForecast = canThreat(role, 'animal', 'analytics.view');
  const [params, setParams] = useSearchParams();
  const kind = work.rows.find((row) => row.key === params.get('kind'))?.key ?? null;
  const [picked, setPicked] = useState<string | null>(null);
  const items = useMemo(() => (kind ? work.items.filter((item) => item.kind === kind) : work.items), [work.items, kind]);
  const planned = useMemo(() => (kind ? [] : work.planned), [work.planned, kind]);
  const places = useMemo(() => workPlaces<WorkItem | PlannedItem>([...items, ...planned]), [items, planned]);
  const place = places.find((entry) => entry.id === picked) ?? null;
  const setKind = (next: WorkKind | null) => {
    setPicked(null);
    setParams(next ? { kind: next } : {}, { replace: true });
  };
  const pending = seesEvents ? allPending(events) : 0;
  const shown = place ? items.filter((item) => place.items.includes(item)) : items;

  return (
    <div className="flex flex-col gap-4">
      <ThreatPageBar description="Everything that waits for someone, most urgent first. Select a number to filter, or a circle on the map to see what waits there." actions={actions} />

      {work.rows.length > 0 && <WorkCounts rows={work.rows} total={work.items.length} active={kind} onChange={setKind} />}

      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-12">
        <div className="flex min-w-0 flex-col *:flex-1 xl:col-span-7">
          <WorkMap places={places} selected={place?.id ?? null} onSelect={setPicked} cameras={cameras} fitKey={kind ?? 'all'} />
        </div>
        <div className="flex min-w-0 flex-col *:flex-1 xl:col-span-5">
          <WorkList
            key={`${kind}-${place?.id}`}
            title={kind ? WORK_KINDS[kind].label : 'Waiting work'}
            items={shown}
            planned={place ? place.items.filter((item): item is PlannedItem => !('tone' in item)) : []}
            atPlace={Boolean(place)}
            onClearPlace={() => setPicked(null)}
            selected={place?.id ?? null}
            onShow={(item) => setPicked(places.find((entry) => entry.items.includes(item))?.id ?? null)}
            footer={
              pending > 0 && (
                <>
                  <p className="text-xs text-muted-foreground">
                    <span className="font-mono tabular-nums">{pending.toLocaleString('en-US')}</span> {pending === 1 ? 'event is' : 'events of every risk level are'} not acknowledged
                  </p>
                  <MoreLink to={`${EVENTS_PATH}?ack=pending`}>View events</MoreLink>
                </>
              )
            }
          />
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-12">
        {seesPlans && <PlannedVisits items={work.planned} className="xl:col-span-7" />}
        {seesEvents && cameras.length > 0 && <Cameras cameras={cameras} events={events} className="xl:col-span-5" />}
        {seesEvents && <Reports events={events} className="xl:col-span-7" />}
        {seesForecast && <WhereToLook site={site} className="xl:col-span-5" />}
      </div>
    </div>
  );
}

/** One number per kind of work. A number is a filter: the map and the list follow it, a second click clears it. */
function WorkCounts({ rows, total, active, onChange }: { rows: TodayRow[]; total: number; active: WorkKind | null; onChange: (kind: WorkKind | null) => void }) {
  const cell = (key: WorkKind | null, label: string, value: number, detail: string | undefined, tone: string) => (
    <button
      key={key ?? 'all'}
      type="button"
      aria-pressed={active === key}
      onClick={() => onChange(active === key ? null : key)}
      className={cn('flex min-w-0 flex-col items-start gap-0.5 rounded-lg px-3 py-2.5 text-left transition-colors', FOCUS, active === key ? 'bg-segment-active ring-1 ring-inset ring-border-strong' : 'hover:bg-muted')}
    >
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className={cn('text-2xl font-semibold tabular-nums tracking-tight', tone)}>{value}</span>
      <span className="text-xs text-muted-foreground">{detail ?? 'No date known'}</span>
    </button>
  );
  return (
    <section aria-label="Waiting work per kind" className="grid grid-cols-2 gap-1 rounded-xl border border-border bg-card p-1.5 shadow-xs sm:grid-cols-[repeat(auto-fit,minmax(10rem,1fr))]">
      {cell(null, 'All waiting work', total, `${rows.length} ${rows.length === 1 ? 'kind' : 'kinds'} of work`, 'text-foreground')}
      {rows.map((row) => cell(row.key, row.label, row.total, row.summary, NUMBER[row.tone]))}
    </section>
  );
}

const toneOf = (items: ReadonlyArray<WorkItem | PlannedItem>) => {
  const tones = items.map((item) => ('tone' in item ? item.tone : 'planned'));
  return LEGEND.find((entry) => tones.includes(entry.tone))!;
};

/** Where the work is: one circle per place in the colour of its most urgent record, over the cables and cameras. */
function WorkMap({ places, selected, onSelect, cameras, fitKey }: { places: ReturnType<typeof workPlaces<WorkItem | PlannedItem>>; selected: string | null; onSelect: (id: string | null) => void; cameras: DeviceWithRelations[]; fitKey: string }) {
  const points = useMemo<MapPoint[]>(() => {
    const ink = readImageryToken('--background');
    return places.map((place) => ({ id: place.id, lat: place.lat, lng: place.lng, colour: readImageryToken(toneOf(place.items).token), ink, radius: place.id === selected ? 18 : 15, label: String(place.items.length), name: place.items.map((item) => item.title).join('. ') }));
  }, [places, selected]);
  const chips = useMemo(() => {
    const [online, offline] = [readImageryToken('--status-online'), readImageryToken('--status-offline')];
    return cameras.flatMap((camera) => {
      const at = placeOfCamera(camera);
      return at ? [{ id: camera.identifier, lat: at.lat, lng: at.lng, text: camera.identifier, colour: camera.connectivityState === 'online' ? online : offline }] : [];
    });
  }, [cameras]);
  const centre = useMemo(() => {
    const at = places[0] ?? chips[0];
    return at ? { lat: at.lat, lng: at.lng } : { lat: 2.9236, lng: 101.4682 };
  }, [places, chips]);
  const lines = useCableLines(centre);
  const place = places.find((entry) => entry.id === selected);
  const focus = place ? { lat: place.lat, lng: place.lng, zoom: 17 } : !places.length ? { ...centre, zoom: 16 } : null;
  return (
    <BentoCard flush title="Where the work is" icon={MapPinned} description="The number on a circle is how many records wait or are planned there. Lines are distribution cables.">
      <LineMap label="Map of the waiting work" lines={lines} points={points} selectedPointId={selected} onSelectPoint={onSelect} chips={chips} focus={focus} fitKey={`${fitKey}-${selected ?? points.length}`} fitPadding={60} className="h-auto min-h-[420px] flex-1 rounded-b-none border-0" />
      <ul aria-label="Colours on the map" className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-4 py-2.5 text-xs text-muted-foreground">
        {LEGEND.map((entry) => (
          <li key={entry.tone} className="flex items-center gap-1.5">
            <span aria-hidden="true" className={cn('size-2.5 rounded-full', entry.dot)} />
            {entry.label}
          </li>
        ))}
        <li>Code labels are cameras</li>
      </ul>
    </BentoCard>
  );
}

/** The records that wait, each with its reason, how long it waits, its place on the map and the page that handles it. */
function WorkList({ title, items, planned, atPlace, onClearPlace, selected, onShow, footer }: { title: string; items: WorkItem[]; planned: PlannedItem[]; atPlace: boolean; onClearPlace: () => void; selected: string | null; onShow: (item: WorkItem) => void; footer: ReactNode }) {
  const { isTablet } = useUiMode();
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, TODAY_CFG.listRows);
  return (
    <BentoCard
      flush
      title={atPlace ? 'At this place' : title}
      icon={ListChecks}
      description={atPlace ? `${items.length} waiting${planned.length ? `, ${planned.length} planned` : ''}` : `${items.length} ${items.length === 1 ? 'record' : 'records'}, most urgent first.`}
      action={
        atPlace && (
          <Button variant="ghost" size="sm" onClick={onClearPlace} className={cn('gap-1.5', isTablet ? 'h-11 px-3 text-sm' : 'h-8 px-2 text-xs')}>
            <X className="size-3.5" />
            Show all places
          </Button>
        )
      }
      footer={footer}
    >
      {items.length || planned.length ? (
        <CardList>
          {shown.map((item) => (
            <WorkLine key={item.key} item={item} active={selected !== null} onShow={() => onShow(item)} />
          ))}
          {planned.map((item) => (
            <PlannedLine key={`planned-${item.key}`} item={item} />
          ))}
          {items.length > shown.length && (
            <li>
              <Button variant="ghost" size="sm" onClick={() => setAll(true)} className={cn('w-full', isTablet ? 'h-11 text-sm' : 'h-9 text-xs')}>
                Show all {items.length}
              </Button>
            </li>
          )}
        </CardList>
      ) : (
        <div className="flex items-center gap-3 px-4 py-6">
          <IconTile icon={CheckCircle2} tone="online" />
          <div className="flex flex-col gap-0.5">
            <p className="text-sm font-semibold text-foreground">Nothing is waiting</p>
            <p className="text-xs text-muted-foreground">New work shows here as soon as it comes in.</p>
          </div>
        </div>
      )}
    </BentoCard>
  );
}

function WorkLine({ item, active, onShow }: { item: WorkItem; active: boolean; onShow: () => void }) {
  const { isTablet } = useUiMode();
  return (
    <li className="flex items-center gap-1 rounded-md transition-colors hover:bg-muted">
      <Link to={item.to} state={BACK} aria-label={`${item.title}. ${item.action}`} className={cn(ROW, 'min-w-0 flex-1 hover:bg-transparent')}>
        {item.image ? <img src={item.image} alt="" className="size-10 shrink-0 rounded-lg border border-border object-cover" loading="lazy" /> : <IconTile icon={ICONS[item.tone]} tone={item.tone} className="size-10" />}
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-sm font-semibold text-foreground">{item.title}</span>
          <span className="text-xs text-muted-foreground">{item.detail}</span>
        </span>
        {item.wait && <span className={cn('shrink-0 text-xs font-medium tabular-nums', item.tone === 'critical' ? 'text-destructive' : 'text-foreground')}>{item.wait}</span>}
        <ChevronRight aria-hidden="true" className="size-3.5 shrink-0 text-link transition-transform group-hover:translate-x-0.5" />
      </Link>
      {!active && item.lat !== null && (
        <button type="button" onClick={onShow} aria-label={`Show ${item.title} on the map`} title="Show on map" className={cn('mr-1 flex shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-foreground', FOCUS, isTablet ? 'size-11' : 'size-8')}>
          <MapPinned className="size-4" strokeWidth={1.5} />
        </button>
      )}
    </li>
  );
}

const KIND_ICON: Record<PlannedKind, LucideIcon> = { Installation: Wrench, Inspection: Search, Observation: Eye };
const whenText = (days: number) => (days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : `In ${days} days`);

/** One planned visit. The kind stands first, so it is never read as an event. */
function PlannedLine({ item }: { item: PlannedItem }) {
  return (
    <li>
      <Link to={item.to} state={BACK} className={cn(ROW, 'min-h-14')}>
        <IconTile icon={KIND_ICON[item.kind]} tone="neutral" className="size-10" />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-sm font-semibold text-foreground">{item.title}</span>
          <span className="text-xs text-muted-foreground">
            {item.kind} · {item.detail}
          </span>
        </span>
        <span className="flex shrink-0 flex-col items-end text-xs">
          <span className="font-medium text-foreground">{whenText(item.days)}</span>
          <span className="text-muted-foreground">{calendarDate(item.date)}</span>
        </span>
        <ChevronRight aria-hidden="true" className="size-3.5 shrink-0 text-link transition-transform group-hover:translate-x-0.5" />
      </Link>
    </li>
  );
}

/** Installations, inspections and roller observations with a date, before they are late. */
function PlannedVisits({ items, className }: { items: PlannedItem[]; className?: string }) {
  const { isTablet } = useUiMode();
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, TODAY_CFG.plannedRows);
  return (
    <BentoCard flush title="Planned field visits" icon={CalendarDays} description={`Work the field team does in the next ${TODAY_CFG.plannedDays} days. These are not events.`} className={className}>
      {items.length ? (
        <CardList>
          {shown.map((item) => (
            <PlannedLine key={item.key} item={item} />
          ))}
          {items.length > shown.length && (
            <li>
              <Button variant="ghost" size="sm" onClick={() => setAll(true)} className={cn('w-full', isTablet ? 'h-11 text-sm' : 'h-9 text-xs')}>
                Show all {items.length}
              </Button>
            </li>
          )}
        </CardList>
      ) : (
        <CardEmpty>No visit is planned in the next {TODAY_CFG.plannedDays} days.</CardEmpty>
      )}
    </BentoCard>
  );
}

/** The cameras that watch for animals. The first one is shown; the rest are one click away. */
function Cameras({ cameras, events, className }: { cameras: DeviceWithRelations[]; events: FalconEvent[]; className?: string }) {
  const latest = useMemo(() => latestByCamera(events), [events]);
  // One that is not online comes first, because it needs a look.
  const camera = [...cameras].sort((a, b) => Number(a.connectivityState === 'online') - Number(b.connectivityState === 'online'))[0];
  const seen = cameraEventsSince(events, camera.identifier, getServerNow().getTime() - 30 * 86_400_000).length;
  return (
    <CameraCard camera={camera} latest={latest.get(camera.identifier)} threatId="animal" countText={`${seen} ${seen === 1 ? 'event' : 'events'} in 30 days`} className={className}>
      {cameras.length > 1 && (
        <Link to={threatPath('animal', 'analysis', 'live')} state={BACK} className={cn('w-fit rounded text-xs font-medium text-link hover:text-link-hover hover:underline', FOCUS)}>
          See all {cameras.length} cameras
        </Link>
      )}
    </CameraCard>
  );
}

/** One line of the report and forecast cards. `meta` stands before the arrow. */
function CardRow({ to, title, detail, image, meta, onClick }: { to: string; title: ReactNode; detail?: ReactNode; image?: string; meta?: ReactNode; onClick?: () => void }) {
  return (
    <li>
      <Link to={to} state={BACK} onClick={onClick} className={cn(ROW, 'min-h-14')}>
        {image && <img src={image} alt="" className="h-10 w-14 shrink-0 rounded-lg border border-border object-cover" loading="lazy" />}
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-sm font-semibold text-foreground">{title}</span>
          {detail && <span className="text-xs text-muted-foreground">{detail}</span>}
        </span>
        {meta && <span className="shrink-0 text-xs text-muted-foreground">{meta}</span>}
        <ChevronRight aria-hidden="true" className="size-3.5 shrink-0 text-link transition-transform group-hover:translate-x-0.5" />
      </Link>
    </li>
  );
}

const CardList = ({ children }: { children: ReactNode }) => <ul className="flex flex-col gap-0.5 p-1.5">{children}</ul>;
const CardEmpty = ({ children }: { children: ReactNode }) => <p className="px-4 py-4 text-xs text-muted-foreground">{children}</p>;

/** What people reported. Camera events far outnumber them, so they are easy to miss in the full list. */
function Reports({ events, className }: { events: FalconEvent[]; className?: string }) {
  const reports = useMemo(() => animalReports(events).slice(0, TODAY_CFG.cardRows), [events]);
  return (
    <BentoCard flush title="Latest reports from people" icon={Megaphone} description="Events that a person created, newest first." action={<MoreLink to={REPORTS_PATH}>View reports</MoreLink>} className={className}>
      {reports.length ? (
        <CardList>
          {reports.map((event) => (
            <CardRow
              key={event.id}
              to={`/events/${event.id}`}
              title={event.type}
              image={event.snapshots[0]}
              detail={
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-mono">{event.id}</span>
                  <PriorityBadge priority={effectivePriority(event) ?? undefined} size="sm" />
                  <RelativeTime date={event.captured} showTooltip={false} />
                </span>
              }
              meta={event.state === 'New' ? 'Not acknowledged' : event.state}
              // Back on the event page returns to the list it belongs to.
              onClick={() => sessionStorage.setItem('last_inbox_url', REPORTS_PATH)}
            />
          ))}
        </CardList>
      ) : (
        <CardEmpty>No reports yet. An event that a person creates shows here.</CardEmpty>
      )}
    </BentoCard>
  );
}

/** The areas most likely to have a fault next month. Three, because their chances are close. */
function WhereToLook({ site, className }: { site: string; className?: string }) {
  const data = predictionOf('animal');
  const forecast = useMemo(() => data && { mean: siteForecast(data, 'month', null).mean, areas: placeForecasts(data, 'areas', 'month', null).slice(0, TODAY_CFG.cardRows) }, [data]);
  return (
    <BentoCard
      flush
      title="Where to look first next month"
      icon={TrendingUp}
      info={`Cabinet areas of ${site} with the highest chance of a fault ticket next month.`}
      description={forecast ? `Forecast: ${aboutTickets(forecast.mean)} ${Math.round(forecast.mean) === 1 ? 'fault' : 'faults'} next month.` : undefined}
      className={className}
      action={data && <MoreLink to={threatPath('animal', 'analysis', 'predictive')}>View prediction</MoreLink>}
    >
      {forecast ? (
        <CardList>
          {forecast.areas.map((area) => (
            <CardRow
              key={area.id}
              to={predictivePath('animal', { place: area.id })}
              title={<span className="font-mono">{area.id}</span>}
              meta={
                <>
                  <span className="font-mono tabular-nums text-foreground">{percent(area.chance)}</span> chance of a fault
                </>
              }
            />
          ))}
        </CardList>
      ) : (
        <CardEmpty>No forecast yet. It shows here once the prediction data is loaded.</CardEmpty>
      )}
    </BentoCard>
  );
}

function MoreLink({ to, children }: { to: string; children: ReactNode }) {
  const { isTablet } = useUiMode();
  return (
    <Link to={to} state={BACK} className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }), '-mr-2 shrink-0 gap-1', isTablet ? 'h-11 px-3 text-sm' : 'h-8 px-2 text-xs')}>
      {children}
      <ChevronRight className="size-3.5" />
    </Link>
  );
}
