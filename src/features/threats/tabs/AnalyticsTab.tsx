import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Activity, BarChart3, Camera, Clock, ShieldAlert, Sparkles } from 'lucide-react';
import { useUiMode } from '@/hooks/useUiMode';
import { getServerNow } from '@/lib/dateTime';
import { cn } from '@/lib/utils';
import type { FalconEvent } from '@/data/events';
import { activityPattern, hourLabel, withinDays } from '../animalAnalysis';
import { threatAnalytics } from '../analytics';
import { THREAT_MESSAGES } from '../config';
import { ThreatEmptyState } from '../ThreatEmptyState';
import { ThreatPageBar } from '../ThreatPageBar';
import { Bars, Columns, StatStrip } from './charts';
import { ObservedChip } from './ObservedChip';
import { Section } from './Section';

const RISK_BAR: Record<string, string> = {
  high: 'bg-severity-high',
  medium: 'bg-severity-medium',
  low: 'bg-severity-low',
  none: 'bg-muted-foreground',
};

const PERIODS = [7, 30, 90] as const;

/**
 * History and patterns page: past incidents of this threat for a chosen period, peak hours and
 * weekdays, then the prediction slot. No prediction model exists yet, so that slot says so.
 */
export function AnalyticsTab({ events, description }: { events: FalconEvent[]; description: string }) {
  const { isTablet } = useUiMode();
  const [params, setParams] = useSearchParams();
  const period = PERIODS.find((days) => String(days) === params.get('period')) ?? 30;
  const { data, pattern, inPeriod } = useMemo(() => {
    const now = getServerNow();
    const list = withinDays(events, period, now);
    return { inPeriod: list, data: threatAnalytics(list, [], now, period), pattern: activityPattern(list) };
  }, [events, period]);

  if (!events.length) return <ThreatEmptyState title="No observed activity" message={THREAT_MESSAGES.noEvents} />;
  const maxDay = Math.max(0, ...data.perDay.map((day) => day.count));

  return (
    <div className="flex flex-col gap-4">
      <ThreatPageBar
        description={description}
        actions={
          <>
            <ObservedChip />
            <div role="group" aria-label="Period" className="flex items-center gap-1 rounded-lg border border-border bg-muted p-0.5">
              {PERIODS.map((days) => (
                <button
                  key={days}
                  type="button"
                  aria-pressed={period === days}
                  onClick={() => {
                    const next = new URLSearchParams(params);
                    next.set('period', String(days));
                    setParams(next, { replace: true });
                  }}
                  className={cn(
                    'rounded-md font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary',
                    isTablet ? 'h-11 px-4 text-sm' : 'h-7 px-2.5 text-xs',
                    period === days ? 'bg-card font-semibold text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {days} days
                </button>
              ))}
            </div>
          </>
        }
      />

      <Section title="Incident history" icon={BarChart3} meta={<span className="text-xs text-muted-foreground">Last {period} days, by captured time</span>}>
        <StatStrip
          className="border-b border-border"
          items={[
            { label: `Events, last ${period} days`, value: inPeriod.length },
            { label: 'High risk', value: data.highRisk },
            { label: 'Not acknowledged', value: data.notAcknowledged },
            { label: 'Peak hour (MYT)', value: pattern.peakHour === null ? '0' : hourLabel(pattern.peakHour) },
          ]}
        />
        <Columns
          title={`Events per day, last ${period} days`}
          note={`Highest day: ${maxDay}`}
          label={`Events per day for the last ${period} days. Highest day: ${maxDay} events.`}
          values={data.perDay.map((day) => day.count)}
          titles={data.perDay.map((day) => `${day.daysAgo === 0 ? 'Today' : `${day.daysAgo}d ago`}: ${day.count} ${day.count === 1 ? 'event' : 'events'}`)}
          axis={[`${period}d ago`, 'Today']}
        />
      </Section>

      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-3">
        <Section title="Peak hours" icon={Clock} className="xl:col-span-2" meta={<span className="text-xs text-muted-foreground">Hour of day, MYT</span>}>
          <Columns
            title="Events per hour of day"
            note={pattern.peakHour === null ? 'No events' : `Peak: ${hourLabel(pattern.peakHour)} with ${pattern.peakCount}`}
            label={pattern.peakHour === null ? 'No events in this period.' : `Events per hour of day. Peak at ${hourLabel(pattern.peakHour)}.`}
            values={pattern.hours}
            titles={pattern.hours.map((count, hour) => `${hourLabel(hour)}: ${count} ${count === 1 ? 'event' : 'events'}`)}
            axis={['00:00', '06:00', '12:00', '18:00', '23:00']}
          />
        </Section>
        <Section title="Day of week" icon={Activity}>
          <Bars rows={pattern.weekdays} />
        </Section>
      </div>

      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-3">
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
