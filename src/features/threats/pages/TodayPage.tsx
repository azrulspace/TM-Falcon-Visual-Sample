import { useMemo, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, ChevronRight, CircleAlert, ClipboardList, Lightbulb, ListChecks, TrendingUp, TriangleAlert, type LucideIcon } from 'lucide-react';
import { BentoCard, IconTile } from '@/components/common/Bento';
import { buttonVariants } from '@/components/ui/button';
import type { FalconEvent } from '@/data/events';
import { ANIMAL_HOME } from '@/features/preventive/paths';
import { aboutTickets, placeForecasts, predictionOf, rangeText, siteForecast, ticketNoun } from '@/features/predictive/model';
import { historyParams } from '@/features/threats/history/explore/query';
import { asHistory, DEFAULT_EXPLORE, exploreFindings, exploreParams, NO_PICK } from '@/features/threats/history/explore/model';
import { canThreat, threatPath } from '@/features/threats/rules';
import { ThreatPageBar, type CameFrom } from '@/features/threats/ThreatPageBar';
import { allPending, EVENTS_PATH, type TodayRow } from '@/features/threats/today';
import { useUiMode } from '@/hooks/useUiMode';
import type { UserRole } from '@/lib/permissions';
import { cn } from '@/lib/utils';

const ROW = 'group flex min-h-11 items-center gap-3 px-4 py-2 transition-colors hover:bg-muted focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary';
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

/** Needs action: the first page of Animal and rodent. Waiting work first, then one pattern and the forecast. */
export function TodayPage({ role, rows, events, site, actions }: { role: UserRole; rows: TodayRow[]; events: FalconEvent[]; site: string; actions?: ReactNode }) {
  const pending = canThreat(role, 'animal', 'events.view') ? allPending(events) : 0;
  const analytics = canThreat(role, 'animal', 'analytics.view');
  return (
    <div className="flex flex-col gap-4">
      <ThreatPageBar description="What is waiting, most urgent first." actions={actions} />
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-12">
        <BentoCard flush title="Waiting work" icon={ListChecks} description={rows.length ? 'Each line opens the page where it is handled.' : undefined} className={analytics ? 'xl:col-span-7' : 'xl:col-span-12'}>
          {rows.length ? (
            <ul className="divide-y divide-border">
              {rows.map((row) => (
                <WorkRow key={row.key} row={row} />
              ))}
            </ul>
          ) : (
            <div className="flex items-center gap-3 px-4 py-6">
              <IconTile icon={CheckCircle2} tone="online" />
              <div className="flex flex-col gap-0.5">
                <p className="text-sm font-semibold text-foreground">Nothing is waiting</p>
                <p className="text-xs text-muted-foreground">New work shows here as soon as it comes in.</p>
              </div>
            </div>
          )}
          {pending > 0 && (
            <Link to={`${EVENTS_PATH}?ack=pending`} state={BACK} className={cn(ROW, 'justify-between border-t border-border')}>
              <span className="text-xs text-muted-foreground">
                <span className="font-mono tabular-nums">{pending.toLocaleString('en-US')}</span> {pending === 1 ? 'event' : 'events'} not acknowledged in total
              </span>
              <Go>Open events</Go>
            </Link>
          )}
        </BentoCard>
        {analytics && <WhatToKnow site={site} />}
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

/** The strongest pattern in the fault tickets, and what to expect next month. */
function WhatToKnow({ site }: { site: string }) {
  const { top } = useMemo(() => exploreFindings(DEFAULT_EXPLORE), []);
  const history = top ? `?${exploreParams(top.apply, NO_PICK, historyParams(asHistory(top.apply)))}` : '';
  const data = predictionOf('animal');
  const forecast = useMemo(() => data && { site: siteForecast(data, 'month', null), area: placeForecasts(data, 'areas', 'month', null)[0] }, [data]);
  return (
    <div className="flex min-w-0 flex-col gap-4 xl:col-span-5">
      <BentoCard
        title="Pattern"
        icon={Lightbulb}
        description="Fault tickets, all of Malaysia."
        footer={<MoreLink to={`${threatPath('animal', 'analysis', 'history')}${history}`}>Open history</MoreLink>}
      >
        <p className="text-sm font-semibold text-foreground">{top ? top.sentence : 'Nothing stands out right now.'}</p>
      </BentoCard>
      <BentoCard title="Next month" icon={TrendingUp} description={`Forecast for ${site}.`} footer={data && <MoreLink to={threatPath('animal', 'analysis', 'predictive')}>Open prediction</MoreLink>}>
        {data && forecast ? (
          <div className="flex flex-col gap-1">
            <p className="text-sm font-semibold text-foreground">
              {aboutTickets(forecast.site.mean)} {ticketNoun(data, Math.round(forecast.site.mean))}
            </p>
            <p className="text-xs text-muted-foreground">
              Likely range {rangeText(forecast.site)}.{forecast.area && <> Look first at <span className="font-mono text-foreground">{forecast.area.id}</span>.</>}
            </p>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">No forecast yet. It shows here once the prediction data is loaded.</p>
        )}
      </BentoCard>
    </div>
  );
}

function MoreLink({ to, children }: { to: string; children: ReactNode }) {
  const { isTablet } = useUiMode();
  return (
    <Link to={to} state={BACK} className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }), 'ml-auto shrink-0 gap-1', isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs')}>
      {children}
      <ChevronRight className="size-3.5" />
    </Link>
  );
}
