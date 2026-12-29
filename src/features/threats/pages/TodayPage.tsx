import { useMemo, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, CheckCircle2, ChevronRight, CircleAlert, ClipboardList, ListChecks, Megaphone, TrendingUp, TriangleAlert, type LucideIcon } from 'lucide-react';
import { BentoCard, IconTile } from '@/components/common/Bento';
import { PriorityBadge } from '@/components/common/PriorityBadge';
import { RelativeTime } from '@/components/common/RelativeTime';
import { buttonVariants } from '@/components/ui/button';
import type { FalconEvent } from '@/data/events';
import { effectivePriority } from '@/data/eventSelectors';
import { ANIMAL_HOME, EFFECTIVENESS_PATH } from '@/features/preventive/paths';
import type { InstallationRequest } from '@/features/preventive/types';
import { aboutTickets, percent, placeForecasts, predictionOf, predictivePath, siteForecast } from '@/features/predictive/model';
import { calendarDate } from '@/features/threats/calendarDate';
import { canThreat, threatPath } from '@/features/threats/rules';
import { ThreatPageBar, type CameFrom } from '@/features/threats/ThreatPageBar';
import { allPending, animalReports, EVENTS_PATH, REPORTS_PATH, TODAY_CFG, type TodayRow } from '@/features/threats/today';
import { useComingUp } from '@/features/threats/useTodayRows';
import { useUiMode } from '@/hooks/useUiMode';
import type { UserRole } from '@/lib/permissions';
import { cn } from '@/lib/utils';

const ROW = 'group flex min-h-11 items-center gap-3 rounded-md px-2.5 py-2 transition-colors hover:bg-muted focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary';
const BACK: CameFrom = { from: { label: 'Needs action', to: ANIMAL_HOME } };
const ICONS: Record<TodayRow['tone'], LucideIcon> = { critical: CircleAlert, warning: TriangleAlert, info: ClipboardList };

function Go({ children }: { children: ReactNode }) {
  return (
    <span className="flex shrink-0 items-center gap-1 text-xs font-medium text-link group-hover:text-link-hover">
      {children}
      <ChevronRight aria-hidden="true" className="size-3.5 transition-transform group-hover:translate-x-0.5" />
    </span>
  );
}

/**
 * Needs action: the first page of Animal and rodent. The waiting work leads the wide column, with the
 * reports people sent under it. What comes next stands beside it: the planned work and the areas to look at first.
 */
export function TodayPage({ role, rows, events, requests, site, actions }: { role: UserRole; rows: TodayRow[]; events: FalconEvent[]; requests: InstallationRequest[]; site: string; actions?: ReactNode }) {
  const seesEvents = canThreat(role, 'animal', 'events.view');
  const seesPlans = canThreat(role, 'animal', 'preventive.view') || canThreat(role, 'animal', 'deterrent.view');
  const seesForecast = canThreat(role, 'animal', 'analytics.view');
  const pending = seesEvents ? allPending(events) : 0;
  return (
    <div className="flex flex-col gap-4">
      <ThreatPageBar description="What is waiting, most urgent first." actions={actions} />
      <div className="grid gap-4 lg:grid-cols-12">
        <div className={cn('flex min-w-0 flex-col gap-4 *:last:flex-1', seesPlans || seesForecast ? 'lg:col-span-6 xl:col-span-7' : 'lg:col-span-12')}>
          <BentoCard
            flush
            title="Waiting work"
            icon={ListChecks}
            description={rows.length ? 'Each line opens the page where it is handled.' : undefined}
            footer={
              pending > 0 && (
                <>
                  <p className="text-xs text-muted-foreground">
                    <span className="font-mono tabular-nums">{pending.toLocaleString('en-US')}</span> {pending === 1 ? 'event' : 'events'} not acknowledged
                  </p>
                  <MoreLink to={`${EVENTS_PATH}?ack=pending`}>View all</MoreLink>
                </>
              )
            }
          >
            {rows.length ? (
              <CardList>
                {rows.map((row) => (
                  <WorkRow key={row.key} row={row} />
                ))}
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
          {seesEvents && <Reports events={events} />}
        </div>
        {(seesPlans || seesForecast) && (
          <div className="flex min-w-0 flex-col gap-4 *:last:flex-1 lg:col-span-6 xl:col-span-5">
            {seesPlans && <ComingUp role={role} requests={requests} />}
            {seesForecast && <WhereToLook site={site} />}
          </div>
        )}
      </div>
    </div>
  );
}

/** One kind of waiting work, always one line however much waits. */
function WorkRow({ row }: { row: TodayRow }) {
  return (
    <li>
      <Link to={row.to} state={BACK} className={ROW}>
        <IconTile icon={ICONS[row.tone]} tone={row.tone} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-sm font-semibold text-foreground">{row.title}</span>
          {row.summary && <span className="text-xs text-muted-foreground">{row.summary}</span>}
        </span>
        <Go>
          <span className="sr-only sm:not-sr-only">{row.action}</span>
        </Go>
      </Link>
    </li>
  );
}

/** One line of a card beside or under the waiting work. `meta` stands before the arrow. */
function CardRow({ to, title, detail, meta, onClick }: { to: string; title: ReactNode; detail?: ReactNode; meta?: ReactNode; onClick?: () => void }) {
  return (
    <li>
      <Link to={to} state={BACK} onClick={onClick} className={cn(ROW, 'min-h-14')}>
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
function Reports({ events }: { events: FalconEvent[] }) {
  const reports = useMemo(() => animalReports(events).slice(0, TODAY_CFG.cardRows), [events]);
  return (
    <BentoCard flush title="Animal reports" icon={Megaphone} description="Reported by people." action={<MoreLink to={REPORTS_PATH}>View reports</MoreLink>}>
      {reports.length ? (
        <CardList>
          {reports.map((event) => (
            <CardRow
              key={event.id}
              to={`/events/${event.id}`}
              title={event.type}
              detail={
                <span className="flex items-center gap-2">
                  <PriorityBadge priority={effectivePriority(event) ?? undefined} size="sm" />
                  <RelativeTime date={event.captured} showTooltip={false} />
                </span>
              }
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

/** Installations, inspections and effectiveness checks that are planned, before they are late. */
function ComingUp({ role, requests }: { role: UserRole; requests: InstallationRequest[] }) {
  const items = useComingUp(role, requests);
  const list = items[0]?.list ?? { to: EFFECTIVENESS_PATH, label: 'View effectiveness' };
  const shown = items.slice(0, TODAY_CFG.comingUpRows);
  return (
    <BentoCard
      flush
      title="Coming up"
      icon={CalendarDays}
      description={items.length > shown.length ? `First ${shown.length} of ${items.length}, next ${TODAY_CFG.comingUpDays} days.` : `Next ${TODAY_CFG.comingUpDays} days.`}
      action={<MoreLink to={list.to}>{list.label}</MoreLink>}
    >
      {shown.length ? (
        <CardList>
          {shown.map((item) => (
            <CardRow key={item.key} to={item.to} title={item.title} detail={[calendarDate(item.date), item.detail].filter(Boolean).join(', ')} meta={item.days === 0 ? 'Today' : item.days === 1 ? 'Tomorrow' : `In ${item.days} days`} />
          ))}
        </CardList>
      ) : (
        <CardEmpty>Nothing planned in the next {TODAY_CFG.comingUpDays} days.</CardEmpty>
      )}
    </BentoCard>
  );
}

/** The areas most likely to have a fault next month. Three, because their chances are close. */
function WhereToLook({ site }: { site: string }) {
  const data = predictionOf('animal');
  const forecast = useMemo(() => data && { mean: siteForecast(data, 'month', null).mean, areas: placeForecasts(data, 'areas', 'month', null).slice(0, TODAY_CFG.cardRows) }, [data]);
  return (
    <BentoCard
      flush
      title="Where to look first"
      icon={TrendingUp}
      info={`Cabinet areas of ${site} with the highest chance of a fault ticket next month.`}
      description={forecast ? `${aboutTickets(forecast.mean)} ${Math.round(forecast.mean) === 1 ? 'fault' : 'faults'} next month.` : undefined}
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
