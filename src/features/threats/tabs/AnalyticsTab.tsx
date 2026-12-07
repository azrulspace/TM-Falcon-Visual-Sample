import { useMemo } from 'react';
import { Activity, BarChart3, Camera, ShieldAlert, Sparkles } from 'lucide-react';
import { InlineNote } from '@/components/common/InlineNote';
import { getServerNow } from '@/lib/dateTime';
import { cn } from '@/lib/utils';
import type { FalconEvent } from '@/data/events';
import { threatAnalytics } from '../analytics';
import { THREAT_MESSAGES } from '../config';
import { ThreatEmptyState } from '../ThreatEmptyState';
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
export function AnalyticsTab({ events }: { events: FalconEvent[] }) {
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
      <InlineNote variant="neutral" compact>
        {THREAT_MESSAGES.observedOnly}
      </InlineNote>

      <div className="grid grid-cols-2 overflow-hidden rounded-xl border border-border bg-card shadow-xs lg:grid-cols-4 lg:divide-x divide-border">
        {kpis.map((kpi, index) => (
          <div key={kpi.label} className={cn('flex flex-col gap-1 px-4 py-3', index >= 2 && 'max-lg:border-t border-border', index % 2 === 1 && 'max-lg:border-l')}>
            <span className="text-xs text-muted-foreground">{kpi.label}</span>
            <span className="text-2xl font-bold tabular-nums text-foreground">{kpi.value}</span>
          </div>
        ))}
      </div>

      <Section title="Events per day" icon={BarChart3} meta={<span className="text-xs text-muted-foreground">Last 30 days, by captured time</span>}>
        <div className="p-4">
          <div role="img" aria-label={`Events per day for the last 30 days. Highest day: ${maxDay} events.`} className="flex h-40 items-end gap-1">
            {data.perDay.map((day) => (
              <div key={day.daysAgo} className="group relative flex h-full flex-1 items-end" title={`${day.daysAgo === 0 ? 'Today' : `${day.daysAgo}d ago`}: ${day.count} events`}>
                <div className={cn('w-full rounded-t-sm', day.count ? 'bg-primary' : 'bg-muted')} style={{ height: `${Math.max(day.count ? 6 : 2, (day.count / maxDay) * 100)}%` }} />
              </div>
            ))}
          </div>
          <div className="mt-2 flex justify-between text-xs text-muted-foreground">
            <span>30d ago</span>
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
        <div className="flex flex-col items-center gap-1 px-4 py-10 text-center">
          <p className="max-w-lg text-xs text-muted-foreground">{THREAT_MESSAGES.predictionNotAvailable}</p>
        </div>
      </Section>
    </div>
  );
}
