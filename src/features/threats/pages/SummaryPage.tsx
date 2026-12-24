import { ListChecks, TrendingUp } from 'lucide-react';
import { MetricStrip, type MetricItem } from '@/components/common/Bento';
import type { FalconEvent } from '@/data/events';
import { useSiteLabel } from '@/features/assets/hooks';
import { todayMyt } from '@/features/preventive/rules';
import type { InstallationRequest } from '@/features/preventive/types';
import { getServerNow } from '@/lib/dateTime';
import type { UserRole } from '@/lib/permissions';
import { BLOCK_HOURS, hourLabel } from '../history/explore/query';
import { RANGE_LABEL } from '../history/explore/range';
import { summaryFacts } from '../summary';
import { ThreatPageBar } from '../ThreatPageBar';

const number = (value: number) => value.toLocaleString('en-US');
const count = (value: number, one: string) => `${number(value)} ${value === 1 ? one : `${one}s`}`;
const lastDay = RANGE_LABEL.split(' to ')[1];

/** "15 and 7 days", or the longest when the list would not read well. */
const lateBy = (days: readonly number[]) => (days.length > 3 ? `up to ${count(days[0], 'day')}` : days.length === 1 ? count(days[0], 'day') : `${days.slice(0, -1).join(', ')} and ${count(days.at(-1)!, 'day')}`);

/** Summary: where an operator starts. What needs attention first, then what the patterns show. Every figure opens the page behind it. Facts and rules are in `summary.ts`. */
export function SummaryPage({ events, requests, devices, role, siteId, description }: { events: readonly FalconEvent[]; requests: readonly InstallationRequest[]; devices: ReadonlyArray<{ type: string; connectivityState: string }>; role: UserRole; siteId: string; description: string }) {
  const site = useSiteLabel()(siteId);
  const { patterns, events: review, cameras, protection } = summaryFacts({ role, events, requests, devices, today: todayMyt(getServerNow()) });

  const attention: MetricItem[] = [];
  if (review)
    attention.push(
      { key: 'high', label: 'High risk events', value: number(review.highPending), caption: review.highPending ? 'Not acknowledged yet' : 'None waits for a review', to: review.toHigh, tone: review.highPending ? 'critical' : 'default' },
      { key: 'pending', label: 'Events not acknowledged', value: number(review.pending), caption: review.total ? `Of ${count(review.total, 'event')}` : 'No events yet', to: review.toPending, tone: review.pending ? 'warning' : 'default' },
    );
  if (protection) {
    const { late, scheduled, toApproved } = protection;
    attention.push({
      key: 'late',
      label: 'Late installations',
      value: number(late.count),
      caption: late.count ? `By ${lateBy(late.days)}, ${late.teams.join(' and ') || 'no team given'}` : scheduled ? `${number(scheduled)} scheduled, on time` : 'None is scheduled',
      to: toApproved,
      tone: late.count ? 'critical' : 'default',
    });
  }
  if (cameras)
    attention.push({
      key: 'cameras',
      label: 'Cameras online',
      value: cameras.total ? `${cameras.online} of ${cameras.total}` : '0',
      caption: cameras.total ? 'Watching for this threat' : 'No camera watches for this threat',
      to: cameras.to,
      tone: !cameras.total ? 'default' : cameras.online === cameras.total ? 'online' : 'warning',
    });

  return (
    <div className="flex flex-col gap-4">
      <ThreatPageBar description={description} />
      {attention.length > 0 && <MetricStrip title="Needs attention" icon={ListChecks} description="Open work now. Each figure opens its list, already filtered." items={attention} />}
      {patterns && (
        <MetricStrip
          title="What the patterns show"
          icon={TrendingUp}
          description={`From TM fault tickets, up to ${lastDay}.`}
          items={[
            {
              key: 'block',
              label: 'Busiest time for faults',
              value: `${hourLabel(patterns.block.start)} to ${hourLabel((patterns.block.start + BLOCK_HOURS) % 24)}`,
              caption: `${number(patterns.block.tickets)} of ${count(patterns.block.total, 'ticket')}, all of Malaysia`,
              to: patterns.block.to,
            },
            {
              key: 'cabinet',
              label: 'Cabinet with the most fault tickets',
              value: <span className="font-mono">{patterns.cabinet.id}</span>,
              caption: `${patterns.cabinet.tickets} of ${patterns.cabinet.total} at ${site}. ${patterns.cabinet.noCabinet} have no cabinet`,
              to: patterns.cabinet.to,
            },
            ...(patterns.forecast ? [{ key: 'forecast', label: 'Fault tickets expected next month', value: patterns.forecast.about, caption: `${patterns.forecast.chance} chance of at least one at ${site}`, to: patterns.forecast.to }] : []),
          ]}
        />
      )}
    </div>
  );
}
