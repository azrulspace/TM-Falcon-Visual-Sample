import { Link, useNavigate } from 'react-router-dom';
import { ClipboardList, Wrench } from 'lucide-react';
import { TablePagination } from '@/components/common/TableParts';
import { useSiteLabel } from '@/features/assets/hooks';
import { cablePath, rollerPath } from '@/features/assets/paths';
import { useRollers } from '@/features/deterrent/store';
import { requestPath } from '@/features/preventive/paths';
import { EMPTY_VALUE } from '@/lib/utils';
import { ActionButton } from '../ActionButton';
import { calendarDate } from '../calendarDate';
import { THREAT_MESSAGES } from '../config';
import { threatPath } from '../rules';
import { ThreatEmptyState } from '../ThreatEmptyState';
import { ThreatPageBar } from '../ThreatPageBar';
import type { ThreatDefinition } from '../types';
import { ROW_STATIC, TD } from './table';
import { CODE_LINK, TableCard } from './TableCard';
import { usePage } from './usePage';

/** Installation records: every roller on a cable, with the request that led to it. */
export function InstallationRecordsTab({ threat, description }: { threat: ThreatDefinition; description: string }) {
  const navigate = useNavigate();
  const site = useSiteLabel();
  const rollers = useRollers();
  const { rows, footer } = usePage(rollers);
  const requests = <ActionButton variant="outline" label="Installation requests" icon={ClipboardList} onClick={() => navigate(threatPath(threat.id, 'preventive', 'requests'))} />;

  return (
    <div className="flex flex-col gap-4">
      <ThreatPageBar description={description} meta={`${rollers.length} ${rollers.length === 1 ? 'installation' : 'installations'}. New records come from installation requests.`} actions={requests} />
      {!rollers.length ? (
        <ThreatEmptyState title="No installation records" message={THREAT_MESSAGES.noRollers} />
      ) : (
        <TableCard
          title="Installed rollers"
          icon={Wrench}
          description="Each row opens the roller, its cable or the request it came from."
          label="Installation records"
          minWidth="min-w-[920px]"
          heads={[{ label: 'Roller' }, { label: 'Cable' }, { label: 'Span' }, { label: 'Length', align: 'right' }, { label: 'Site' }, { label: 'Installed' }, { label: 'Request' }]}
          footer={<TablePagination {...footer} range noun={['record', 'records']} />}
        >
          {rows.map((row) => (
            <tr key={row.key} className={ROW_STATIC}>
              <td className={TD}>
                <Link to={rollerPath(row.key)} className={`${CODE_LINK} font-mono`}>
                  {row.code}
                </Link>
              </td>
              <td className={TD}>
                {row.cableId ? (
                  <Link to={cablePath(row.cableId)} className={CODE_LINK}>
                    {row.cableCode}
                  </Link>
                ) : (
                  row.cableCode
                )}
              </td>
              <td className={`${TD} text-foreground`}>{row.span}</td>
              <td className={`${TD} text-right tabular-nums text-foreground`}>{row.lengthM} m</td>
              <td className={`${TD} text-foreground`}>{site(row.siteId)}</td>
              <td className={`${TD} text-foreground`}>{calendarDate(row.installedAt)}</td>
              <td className={TD}>
                {row.requestId ? (
                  <Link to={requestPath(row.requestId)} className={`${CODE_LINK} font-mono`}>
                    {row.requestId}
                  </Link>
                ) : (
                  <span className="text-muted-foreground">{EMPTY_VALUE}</span>
                )}
              </td>
            </tr>
          ))}
        </TableCard>
      )}
    </div>
  );
}
