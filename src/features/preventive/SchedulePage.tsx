import { Link, useNavigate } from 'react-router-dom';
import { CalendarDays, Wrench } from 'lucide-react';
import { TablePagination } from '@/components/common/TableParts';
import { useSiteLabel } from '@/features/assets/hooks';
import { ActionButton } from '@/features/threats/ActionButton';
import { calendarDate } from '@/features/threats/calendarDate';
import { Section } from '@/features/threats/tabs/Section';
import { ROW_STATIC, TD } from '@/features/threats/tabs/table';
import { CODE_LINK, TableCard } from '@/features/threats/tabs/TableCard';
import { usePage } from '@/features/threats/tabs/usePage';
import { ThreatEmptyState } from '@/features/threats/ThreatEmptyState';
import { ThreatPageBar } from '@/features/threats/ThreatPageBar';
import type { UserRole } from '@/lib/permissions';
import { EMPTY_VALUE } from '@/lib/utils';
import { PREVENTIVE_MESSAGES } from './config';
import { recordInstallationPath, requestPath } from './paths';
import { canTakeAction, scheduledRequests } from './rules';
import type { InstallationRequest } from './types';

/** Schedule: the installation date of every approved request, the earliest first. */
export function SchedulePage({ requests, role, description }: { requests: InstallationRequest[]; role: UserRole; description: string }) {
  const navigate = useNavigate();
  const site = useSiteLabel();
  const scheduled = scheduledRequests(requests);
  const { rows, footer } = usePage(scheduled);

  return (
    <div className="flex flex-col gap-4">
      <ThreatPageBar description={description} meta={`${scheduled.length} ${scheduled.length === 1 ? 'installation' : 'installations'} scheduled.`} />
      {!scheduled.length ? (
        <ThreatEmptyState icon={CalendarDays} title="No installations scheduled" message="Approved requests show here with their installation date." />
      ) : (
        <Section title="Scheduled installations" icon={CalendarDays} description="The earliest first. Record the installation once the field team is done.">
          <TableCard
            label="Scheduled installations"
            framed={false}
            minWidth="min-w-[760px]"
            heads={[{ label: 'Installation date' }, { label: 'Request' }, { label: 'Cable span' }, { label: 'Site' }, { label: 'Actions', hidden: true }]}
            footer={<TablePagination {...footer} range noun={['installation', 'installations']} />}
          >
            {rows.map((item) => (
              <tr key={item.id} className={ROW_STATIC}>
                <td className={`${TD} text-foreground`}>{calendarDate(item.plannedFor!)}</td>
                <td className={TD}>
                  <Link to={requestPath(item.id)} className={`${CODE_LINK} font-mono`}>
                    {item.id}
                  </Link>
                </td>
                <td className={`${TD} text-muted-foreground`}>{EMPTY_VALUE}</td>
                <td className={`${TD} text-foreground`}>{site(item.siteId)}</td>
                <td className={TD}>
                  <span className="flex justify-end">
                    <ActionButton
                      variant="outline"
                      label="Record installation"
                      ariaLabel={`Record installation for ${item.id}`}
                      icon={Wrench}
                      disabledReason={canTakeAction(role, item, 'record') ? undefined : PREVENTIVE_MESSAGES.forbidden}
                      onClick={() => navigate(recordInstallationPath(item.id))}
                    />
                  </span>
                </td>
              </tr>
            ))}
          </TableCard>
        </Section>
      )}
    </div>
  );
}
