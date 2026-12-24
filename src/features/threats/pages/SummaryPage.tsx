import { useSearchParams } from 'react-router-dom';
import { ListChecks, TrendingUp } from 'lucide-react';
import { BentoCard, MetricStrip, type MetricItem } from '@/components/common/Bento';
import { SegmentedRadio } from '@/components/common/SegmentedRadio';
import { useAppContext } from '@/contexts/AppContext';
import type { FalconEvent } from '@/data/events';
import { todayMyt } from '@/features/preventive/rules';
import type { InstallationRequest } from '@/features/preventive/types';
import { useSites } from '@/features/sites/hooks';
import { getServerNow } from '@/lib/dateTime';
import type { UserRole } from '@/lib/permissions';
import { hourLabel } from '../history/explore/query';
import { RANGE_LABEL } from '../history/explore/range';
import { parseSummaryScope, summaryFacts, type SummaryFacts, type SummaryScope } from '../summary';
import { ThreatPageBar } from '../ThreatPageBar';

const number = (value: number) => value.toLocaleString('en-US');
const count = (value: number, one: string) => `${number(value)} ${value === 1 ? one : `${one}s`}`;
const MALAYSIA = 'All of Malaysia';
const CHANGE_SITE = 'Change the site at the top of the page.';

/** "15 and 7 days", or the longest when the list would not read well. */
const lateBy = (days: readonly number[]) => (days.length > 3 ? `up to ${count(days[0], 'day')}` : days.length === 1 ? count(days[0], 'day') : `${days.slice(0, -1).join(', ')} and ${count(days.at(-1)!, 'day')}`);

type Patterns = NonNullable<SummaryFacts['patterns']>;

const busiestItem = ({ busiest, tickets }: Patterns['national'] | NonNullable<Patterns['site']>): MetricItem => ({
  key: 'busiest',
  label: 'Busiest time for faults',
  value: `${hourLabel(busiest.start)} to ${hourLabel(busiest.end % 24)}`,
  caption: `${number(busiest.tickets)} of ${count(tickets, 'ticket')} started then`,
  to: busiest.to,
});

const nationalItems = (facts: Patterns['national']): MetricItem[] => [
  busiestItem(facts),
  { key: 'state', label: 'State with the most fault tickets', value: facts.state.name, caption: count(facts.state.tickets, 'ticket'), to: facts.state.to },
  { key: 'exchange', label: 'Exchange with the most fault tickets', value: facts.exchange.name, caption: `${facts.exchange.code}, ${count(facts.exchange.tickets, 'ticket')}`, to: facts.exchange.to },
];

const siteItems = (facts: NonNullable<Patterns['site']>): MetricItem[] => [
  busiestItem(facts),
  { key: 'cabinet', label: 'Cabinet with the most fault tickets', value: <span className="font-mono">{facts.cabinet.id}</span>, caption: `${count(facts.cabinet.tickets, 'ticket')}. ${facts.cabinet.noCabinet} of ${facts.tickets} name no cabinet`, to: facts.cabinet.to },
  ...(facts.forecast ? [{ key: 'forecast', label: 'Fault tickets expected next month', value: facts.forecast.about, caption: `${facts.forecast.chance} chance of at least one. From ${count(facts.forecast.tickets, 'ticket')}, ${facts.forecast.period}`, to: facts.forecast.to }] : []),
];

/** Summary: where an operator starts. What needs attention first, then what the patterns show. Every figure opens the page behind it. Facts and rules are in `summary.ts`. */
export function SummaryPage({ events, requests, devices, role, description }: { events: readonly FalconEvent[]; requests: readonly InstallationRequest[]; devices: ReadonlyArray<{ type: string; connectivityState: string }>; role: UserRole; description: string }) {
  // The site tab follows the site picked in the page header.
  const { selectedSite: site } = useAppContext();
  const { sites } = useSites();
  const [params, setParams] = useSearchParams();
  const scope = parseSummaryScope(params);
  const { patterns, events: review, cameras, protection } = summaryFacts({ role, events, requests, devices, today: todayMyt(getServerNow()), siteId: sites.find((item) => item.name === site)?.id });

  const shown = patterns?.[scope];
  const card = {
    title: 'What the patterns show',
    icon: TrendingUp,
    // On a phone the switch goes under the title: beside it, it covers the text.
    className: 'max-sm:[&>div:first-child]:flex-col',
    // ponytail: every role gets both scopes. Leave the switch out for an account with one site once accounts carry their sites.
    action: <SegmentedRadio<SummaryScope> label="Place of the patterns" options={[{ value: 'site', label: site }, { value: 'national', label: MALAYSIA }]} value={scope} onChange={(next) => setParams(next === 'national' ? { scope: next } : {}, { replace: true })} />,
  };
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
      {patterns &&
        (shown ? (
          <MetricStrip
            {...card}
            description={`${scope === 'site' ? site : MALAYSIA}, ${count(shown.tickets, 'fault ticket')} from ${RANGE_LABEL}.${scope === 'site' ? ` ${CHANGE_SITE}` : ''}`}
            items={'cabinet' in shown ? siteItems(shown) : nationalItems(shown)}
          />
        ) : (
          <BentoCard {...card} description={CHANGE_SITE}>
            <p role="status" className="py-6 text-center text-xs text-muted-foreground">
              <span className="mb-1 block text-sm font-semibold text-foreground">No fault ticket data for this site yet</span>
              All of Malaysia still shows the national patterns.
            </p>
          </BentoCard>
        ))}
    </div>
  );
}
