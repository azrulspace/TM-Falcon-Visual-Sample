import { useMemo } from 'react';
import { Activity, BarChart3, Camera, Info, ShieldAlert, Sparkles } from 'lucide-react';
import { getServerNow } from '@/lib/dateTime';
import { cn } from '@/lib/utils';
import type { FalconEvent } from '@/data/events';
import { threatAnalytics } from '../analytics';
import { THREAT_MESSAGES } from '../config';
import { ThreatEmptyState } from '../ThreatEmptyState';
import { ThreatPageBar } from '../ThreatPageBar';
import { Section } from './Section';

const RISK_BAR: Record<string, string> = {
  high: 'bg-severity-high',
  medium: 'bg-severity-medium',
  low: 'bg-severity-low',
  none: 'bg-muted-foreground',
};

function Bars({ rows, colour }: { rows: Array<{ label: string; count: number; key?: string }>; colour?: (key?: string) => string }) {
  const max = Math.max(1, ...rows.map((row) => row.count));
  return (
    <ul className="flex flex-col gap-3 p-4">
      {rows.map((row) => (
        <li key={row.label} className="flex flex-col gap-1.5 text-xs">
          <span className="flex items-center justify-between gap-3">
            <span className="truncate text-foreground">{row.label}</span>
            <span className="font-mono tabular-nums text-muted-foreground">{row.count}</span>
          </span>
          <span className="h-2 w-full overflow-hidden rounded-full bg-muted" aria-hidden="true">
            <span className={cn('block h-full rounded-full', colour ? colour(row.key) : 'bg-primary')} style={{ width: `${(row.count / max) * 100}%` }} />
          </span>
        </li>
      ))}
    </ul>
  );
}

/**
 * Analysis and prediction page: observed counts and trends of this threat's events, then the
 * prediction slot. No prediction model exists yet, so that slot says so and shows no numbers.
 */
export function AnalyticsTab({ events, description }: { events: FalconEvent[]; description: string }) {
  const data = useMemo(() => threatAnalytics(events, [], getServerNow()), [events]);
  if (!events.length) return <ThreatEmptyState title="No observed activity" message={THREAT_MESSAGES.noEvents} />;
  const maxDay = Math.max(1, ...data.perDay.map((day) => day.count));
  const kpis = [
    { label: 'Last 24 hours', value: data.last24h },
    { label: 'Last 7 days', value: data.last7d },
    { label: 'Last 30 days', value: data.last30d },
    { label: 'All events', value: data.total },
  ];

  return (
    <div className="flex flex-col gap-4">
      <ThreatPageBar
        description={description}
        actions={
          <span className="inline-flex h-6 items-center gap-1 rounded-[6px] border border-border bg-muted px-2 text-xs font-medium text-muted-foreground">
            <Info className="size-3 shrink-0" strokeWidth={1.5} />
            {THREAT_MESSAGES.observedOnly.replace(/\.$/, '')}
          </span>
        }
      />

      <Section title="Activity" icon={BarChart3} meta={<span className="text-xs text-muted-foreground">By captured time</span>}>
        <dl className="grid grid-cols-2 border-b border-border lg:grid-cols-4">
          {kpis.map((kpi, index) => (
            <div key={kpi.label} className={cn('flex flex-col gap-1 border-border px-4 py-3', index % 2 === 1 && 'border-l', index >= 2 && 'border-t lg:border-t-0', index >= 1 && 'lg:border-l')}>
              <dt className="text-xs text-muted-foreground">{kpi.label}</dt>
              <dd className="text-2xl font-bold tabular-nums text-foreground">{kpi.value}</dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-col gap-2 p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="font-semibold text-foreground">Events per day, last 30 days</span>
            <span className="tabular-nums">Highest day: {maxDay}</span>
          </div>
          <div role="img" aria-label={`Events per day for the last 30 days. Highest day: ${maxDay} events.`} className="relative flex h-32 items-end gap-1 border-b border-border">
            <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 border-t border-dashed border-border" />
            <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-border" />
            {data.perDay.map((day) => (
              <div key={day.daysAgo} className="group relative flex h-full flex-1 items-end justify-center" title={`${day.daysAgo === 0 ? 'Today' : `${day.daysAgo}d ago`}: ${day.count} ${day.count === 1 ? 'event' : 'events'}`}>
                {day.count > 0 && <div className="w-full max-w-6 rounded-t-sm bg-primary opacity-60 transition-opacity group-hover:opacity-100" style={{ height: `${Math.max(6, (day.count / maxDay) * 100)}%` }} />}
              </div>
            ))}
          </div>
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>30d ago</span>
            <span>15d ago</span>
            <span>Today</span>
          </div>
        </div>
      </Section>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Section title="By risk level" icon={ShieldAlert}>
          <Bars rows={data.byRisk.map((row) => ({ label: row.label, count: row.count, key: row.key }))} colour={(key) => RISK_BAR[key ?? 'none']} />
        </Section>
        <Section title="Top activities" icon={Activity}>
          <Bars rows={data.byActivity} />
        </Section>
        <Section title="Top devices" icon={Camera}>
          <Bars rows={data.byDevice} />
        </Section>
      </div>

      <Section title="Prediction" icon={Sparkles} meta={<span className="rounded-md border border-border bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">Not available yet</span>}>
        <div className="flex flex-col items-center gap-1 px-4 py-6 text-center">
          <p className="max-w-lg text-xs text-muted-foreground">{THREAT_MESSAGES.predictionNotAvailable}</p>
        </div>
      </Section>
    </div>
  );
}
