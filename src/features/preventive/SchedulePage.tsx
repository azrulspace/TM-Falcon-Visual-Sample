import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CalendarDays, Clock3, TriangleAlert, Wrench } from 'lucide-react';
import { SearchField } from '@/components/common/SearchField';
import { SegmentedRadio } from '@/components/common/SegmentedRadio';
import { TablePagination } from '@/components/common/TableParts';
import { useSiteLabel } from '@/features/assets/hooks';
import { ActionButton } from '@/features/threats/ActionButton';
import { calendarDate } from '@/features/threats/calendarDate';
import { Section } from '@/features/threats/tabs/Section';
import { ROW_STATIC, TD } from '@/features/threats/tabs/table';
import { ActionCell, CODE_LINK, NoMatchRow, TableCard, TableToolbar } from '@/features/threats/tabs/TableCard';
import { useTableView } from '@/features/threats/tabs/usePage';
import { ThreatEmptyState } from '@/features/threats/ThreatEmptyState';
import { ThreatPageBar, type CameFrom } from '@/features/threats/ThreatPageBar';
import type { UserRole } from '@/lib/permissions';
import { getServerNow } from '@/lib/dateTime';
import { cn } from '@/lib/utils';
import { PREVENTIVE_MESSAGES } from './config';
import { recordInstallationPath, requestPath, SCHEDULE_PATH } from './paths';
import { canTakeAction, dueState, scheduledRequests, todayMyt } from './rules';
import { ScheduleCalendar } from './ScheduleCalendar';
import type { InstallationRequest } from './types';

const days = (count: number) => `${count} ${count === 1 ? 'day' : 'days'}`;

/** How an installation date stands against today. Late work is named, so nobody has to compare dates. */
function DueBadge({ plannedFor, today }: { plannedFor: string; today: string }) {
  const due = dueState(plannedFor, today);
  const Icon = due.state === 'overdue' ? TriangleAlert : Clock3;
  return (
    <span
      className={cn(
        'inline-flex h-6 items-center gap-1 rounded-[6px] border px-2 text-xs font-medium',
        due.state === 'overdue' ? 'border-status-offline-border bg-status-offline-tint text-status-offline' : due.state === 'today' ? 'border-status-warning-border bg-status-warning-tint text-status-warning' : 'border-border bg-muted text-foreground',
      )}
    >
      <Icon aria-hidden="true" className="size-3" />
      {due.state === 'overdue' ? `${days(due.days)} late` : due.state === 'today' ? 'Today' : `In ${days(due.days)}`}
    </span>
  );
}

/** Schedule: the installation date of every approved request, the earliest first. */
export function SchedulePage({ requests, role, description }: { requests: InstallationRequest[]; role: UserRole; description: string }) {
  const navigate = useNavigate();
  const site = useSiteLabel();
  const scheduled = scheduledRequests(requests);
  const today = todayMyt(getServerNow());
  const [view, setView] = useState<'list' | 'calendar'>('list');
  const late = scheduled.filter((item) => dueState(item.plannedFor!, today).state === 'overdue').length;
  const { rows, footer, sort, query, search } = useTableView(scheduled, {
    fields: (item) => [item.id, item.reason, item.event.id, site(item.siteId), item.assignedTeam],
    values: { date: (item) => item.plannedFor, request: (item) => item.id },
  });

  return (
    <div className="flex flex-col gap-4">
      <ThreatPageBar
        description={description}
        meta={`${scheduled.length} ${scheduled.length === 1 ? 'installation' : 'installations'} scheduled${late ? `, ${late} past ${late === 1 ? 'its' : 'their'} date` : ''}.`}
        actions={
          scheduled.length > 0 && (
            <SegmentedRadio
              label="Schedule view"
              value={view}
              onChange={setView}
              options={[
                { value: 'list', label: 'List' },
                { value: 'calendar', label: 'Calendar' },
              ]}
            />
          )
        }
      />
      {!scheduled.length ? (
        <ThreatEmptyState icon={CalendarDays} title="No installations scheduled" message="Approved requests show here with their installation date." />
      ) : view === 'calendar' ? (
        <Section title="Installation calendar" icon={CalendarDays} description="Each installation on its date with the field team. Late ones are marked.">
          <ScheduleCalendar scheduled={scheduled} today={today} />
        </Section>
      ) : (
        <Section title="Scheduled installations" icon={CalendarDays} description="The earliest first. Record the installation once the field team is done.">
          <TableCard
            label="Scheduled installations"
            framed={false}
            minWidth="min-w-[860px]"
            toolbar={
              <TableToolbar count={`${footer.total} of ${scheduled.length} installations`}>
                <SearchField label="Search scheduled installations" placeholder="Request, reason, event or site" value={query} onChange={search} />
              </TableToolbar>
            }
            sort={sort}
            heads={[{ label: 'Installation date', sortKey: 'date' }, { label: 'Due' }, { label: 'Request', sortKey: 'request' }, { label: 'Reason' }, { label: 'Field team' }, { label: 'Site' }, { label: 'Actions', hidden: true, action: true }]}
            footer={<TablePagination {...footer} range noun={['installation', 'installations']} />}
          >
            {!rows.length && <NoMatchRow columns={7} message={`No installation matches "${query}".`} onClear={() => search('')} />}
            {rows.map((item) => (
              <tr key={item.id} className={ROW_STATIC}>
                <td className={`${TD} text-foreground`}>{calendarDate(item.plannedFor!)}</td>
                <td className={TD}>
                  <DueBadge plannedFor={item.plannedFor!} today={today} />
                </td>
                <td className={TD}>
                  <Link to={requestPath(item.id)} className={`${CODE_LINK} font-mono`}>
                    {item.id}
                  </Link>
                </td>
                <td className={cn(TD, 'max-w-64 truncate text-foreground')} title={item.reason}>
                  {item.reason}
                </td>
                <td className={`${TD} text-foreground`}>{item.assignedTeam ?? <span className="text-muted-foreground">Not given</span>}</td>
                <td className={`${TD} text-foreground`}>{site(item.siteId)}</td>
                <ActionCell>
                    <ActionButton
                      variant="outline"
                      label="Record installation"
                      ariaLabel={`Record installation for ${item.id}`}
                      icon={Wrench}
                      disabledReason={canTakeAction(role, item, 'record') ? undefined : PREVENTIVE_MESSAGES.forbidden}
                      onClick={() => navigate(recordInstallationPath(item.id), { state: { from: { label: 'Schedule', to: SCHEDULE_PATH } } satisfies CameFrom })}
                    />
                </ActionCell>
              </tr>
            ))}
          </TableCard>
        </Section>
      )}
    </div>
  );
}
