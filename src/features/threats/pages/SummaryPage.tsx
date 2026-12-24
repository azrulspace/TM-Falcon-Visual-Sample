import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, ListChecks, ShieldCheck, TrendingUp } from 'lucide-react';
import { BentoCard } from '@/components/common/Bento';
import type { FalconEvent } from '@/data/events';
import { useSiteLabel } from '@/features/assets/hooks';
import { useImpact } from '@/features/deterrent/store';
import { todayMyt } from '@/features/preventive/rules';
import type { InstallationRequest } from '@/features/preventive/types';
import { getServerNow } from '@/lib/dateTime';
import type { UserRole } from '@/lib/permissions';
import { cn } from '@/lib/utils';
import { BLOCK_HOURS, hourLabel } from '../history/explore/query';
import { RANGE_LABEL } from '../history/explore/range';
import { summaryFacts } from '../summary';
import { ThreatPageBar } from '../ThreatPageBar';

const count = (value: number, one: string, many = `${one}s`) => `${value.toLocaleString('en-US')} ${value === 1 ? one : many}`;
const lastDay = RANGE_LABEL.split(' to ')[1];

/** One fact: the answer first, then what it covers. The whole row opens the page behind it. */
function Fact({ to, question, answer, note, alert = false, className }: { to: string; question?: string; answer: ReactNode; note: string; alert?: boolean; className?: string }) {
  return (
    <Link to={to} className={cn('group flex min-h-16 min-w-0 flex-1 items-center gap-3 p-4 text-xs transition-colors hover:bg-muted focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary', className)}>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        {question && <span className="text-muted-foreground">{question}</span>}
        <span className={cn('text-sm font-semibold', alert ? 'text-status-offline' : 'text-foreground')}>{answer}</span>
        <span className="text-muted-foreground">{note}</span>
      </span>
      <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
}

/** "15 and 7 days", or the longest when the list would not read well. */
const lateBy = (days: readonly number[]) => (days.length > 3 ? `up to ${count(days[0], 'day')}` : days.length === 1 ? count(days[0], 'day') : `${days.slice(0, -1).join(', ')} and ${count(days.at(-1)!, 'day')}`);

/** Summary: where an operator starts. Three blocks, each line leads to the page behind it. Facts and rules are in `summary.ts`. */
export function SummaryPage({ events, requests, role, siteId, description }: { events: readonly FalconEvent[]; requests: readonly InstallationRequest[]; role: UserRole; siteId: string; description: string }) {
  const site = useSiteLabel()(siteId);
  const facts = summaryFacts({ role, events, requests, impact: useImpact(), today: todayMyt(getServerNow()) });
  const { patterns, events: review, protection } = facts;

  return (
    <div className="flex flex-col gap-4">
      <ThreatPageBar description={description} />
      {patterns && (
        <BentoCard flush title="What the patterns show" icon={TrendingUp} description={`From TM fault tickets, up to ${lastDay}`}>
          <div className="flex flex-col divide-y divide-border lg:flex-row lg:divide-x lg:divide-y-0">
            <Fact
              to={patterns.block.to}
              question="When do faults start?"
              answer={`Most often from ${hourLabel(patterns.block.start)} to ${hourLabel((patterns.block.start + BLOCK_HOURS) % 24)}`}
              note={`${patterns.block.tickets.toLocaleString('en-US')} of ${count(patterns.block.total, 'ticket')}, all of Malaysia`}
            />
            <Fact
              to={patterns.cabinet.to}
              question="Which cabinet has the most?"
              answer={
                <>
                  <span className="font-mono">{patterns.cabinet.id}</span>, with {count(patterns.cabinet.tickets, 'fault ticket')}
                </>
              }
              note={`Of ${patterns.cabinet.total} at ${site}. ${patterns.cabinet.noCabinet} have no cabinet`}
            />
            {patterns.forecast && (
              <Fact
                to={patterns.forecast.to}
                question="What should we expect next month?"
                answer={`${patterns.forecast.about} fault ${patterns.forecast.about.endsWith(' 1') ? 'ticket' : 'tickets'}`}
                note={`${patterns.forecast.chance} chance of at least one at ${site}`}
              />
            )}
          </div>
        </BentoCard>
      )}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        {review && (
          <BentoCard flush title="Events to review" icon={ListChecks} description="Camera and manual events that nobody acknowledged yet">
            <div className="flex flex-col divide-y divide-border">
              <Fact
                to={review.toHigh}
                alert={review.highPending > 0}
                answer={review.highPending ? count(review.highPending, 'high risk event') : 'No high risk events'}
                note={review.highPending ? 'Not acknowledged yet' : 'None waits for a review'}
              />
              <Fact
                to={review.toPending}
                answer={review.pending ? `${count(review.pending, 'event')} not acknowledged` : 'No events to review'}
                note={`${count(review.camera, 'event')} from cameras and ${review.people.toLocaleString('en-US')} from people in all`}
              />
            </div>
          </BentoCard>
        )}
        {protection && (
          <BentoCard flush title="Protection under way" icon={ShieldCheck} description="Roller installations and what the checks say">
            <div className="flex flex-col divide-y divide-border">
              <Fact
                to={protection.toApproved}
                alert={protection.late.count > 0}
                answer={protection.late.count ? `${count(protection.late.count, 'installation')} late` : 'No installation is late'}
                note={protection.late.count ? `By ${lateBy(protection.late.days)}, ${protection.late.teams.join(' and ') || 'no team given'}` : protection.scheduled ? `${count(protection.scheduled, 'installation')} scheduled` : 'None is scheduled'}
              />
              <Fact
                to={protection.toEffectiveness}
                answer={protection.completed ? `${count(protection.completed, 'installation')} completed` : 'No installation completed yet'}
                note={protection.checks.compared ? `${count(protection.checks.compared, 'roller')} checked, ${protection.checks.working} working` : 'No checks recorded yet, so results are unknown'}
              />
            </div>
          </BentoCard>
        )}
      </div>
    </div>
  );
}
