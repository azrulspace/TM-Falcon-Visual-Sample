import { useSearchParams } from 'react-router-dom';
import { CalendarClock, CalendarDays } from 'lucide-react';
import { useSiteLabel } from '@/features/assets/hooks';
import type { FalconEvent } from '@/data/events';
import { ActionButton } from '@/features/threats/ActionButton';
import { calendarDate } from '@/features/threats/calendarDate';
import { canThreat } from '@/features/threats/rules';
import { Section } from '@/features/threats/tabs/Section';
import { ROW, TD, TH } from '@/features/threats/tabs/table';
import { ThreatPageBar } from '@/features/threats/ThreatPageBar';
import type { ThreatDefinition } from '@/features/threats/types';
import { getServerNow } from '@/lib/dateTime';
import type { UserRole } from '@/lib/permissions';
import { cn } from '@/lib/utils';
import { installationSchedule } from './history';
import { RequestSheet } from './RequestSheet';
import { todayMyt } from './rules';
import type { InstallationRequest } from './types';

/**
 * Installation scheduling: approved requests that still need a date, then the booked dates in
 * order. A row opens the same request panel, where the operator sets the date.
 */
export function SchedulePage({ threat, requests, events, role, description }: { threat: ThreatDefinition; requests: InstallationRequest[]; events: FalconEvent[]; role: UserRole; description: string }) {
  const [params, setParams] = useSearchParams();
  const site = useSiteLabel();
  const { waiting, scheduled } = installationSchedule(requests);
  const today = todayMyt(getServerNow());
  const canSchedule = canThreat(role, threat.id, 'preventive.approve');
  const open = (id: string | null) => {
    const next = new URLSearchParams(params);
    if (id) next.set('request', id);
    else next.delete('request');
    setParams(next, { replace: true });
  };

  const table = (rows: InstallationRequest[], dated: boolean) => (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] table-fixed border-collapse text-xs">
        <thead className="border-b border-border bg-muted">
          <tr>
            <th className={`${TH} w-48`}>{dated ? 'Installation date' : 'Approved on'}</th>
            <th className={`${TH} w-32`}>Request</th>
            <th className={`${TH} w-48`}>Cable span</th>
            <th className={TH}>Site</th>
            <th className={`${TH} w-40`}>
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((item) => {
            const late = dated && (item.scheduledFor ?? '') < today;
            return (
              <tr key={item.id} className={ROW} onClick={() => open(item.id)}>
                <td className={cn(TD, late ? 'font-semibold text-status-offline' : 'text-foreground')}>
                  {dated ? `${calendarDate(item.scheduledFor!)}${item.scheduledFor === today ? ', today' : late ? ', not recorded' : ''}` : item.approvedAt ? calendarDate(item.approvedAt.slice(0, 10)) : ''}
                </td>
                <td className={TD}>
                  <button type="button" className="font-mono font-semibold text-link hover:underline">
                    {item.id}
                  </button>
                </td>
                <td className={`${TD} font-mono text-foreground`}>{item.cableCode}</td>
                <td className={`${TD} truncate text-foreground`}>{site(item.siteId)}</td>
                <td className={`${TD} text-right`}>
                  {!dated && <ActionButton variant="outline" icon={CalendarDays} label="Set date" disabledReason={canSchedule ? undefined : 'An operator arranges the installation date.'} onClick={() => open(item.id)} />}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
  const empty = (text: string) => <p className="px-4 py-6 text-center text-xs text-muted-foreground">{text}</p>;

  return (
    <div className="flex flex-col gap-4">
      <ThreatPageBar description={description} meta={`${scheduled.length} scheduled, ${waiting.length} waiting for a date.`} />
      <Section title="Waiting for a date" icon={CalendarClock}>
        {waiting.length ? table(waiting, false) : empty('Every approved request has a date.')}
      </Section>
      <Section title="Scheduled installations" icon={CalendarDays}>
        {scheduled.length ? table(scheduled, true) : empty('No installation is scheduled.')}
      </Section>
      <RequestSheet
        request={requests.find((item) => item.id === params.get('request')) ?? null}
        role={role}
        eventRoute={(id) => `/events/${events.find((event) => event.id === id)?.uuid ?? id}`}
        onOpenChange={(next) => !next && open(null)}
      />
    </div>
  );
}
