import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, ClipboardList, Wrench } from 'lucide-react';
import { SearchField } from '@/components/common/SearchField';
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
import { ROW, TD } from './table';
import { ActionCell, CODE_LINK, NoMatchRow, RowAction, TableCard, TableToolbar } from './TableCard';
import { useTableView } from './usePage';

/** Installation records: every roller on a cable, with the request that led to it. */
export function InstallationRecordsTab({ threat, description }: { threat: ThreatDefinition; description: string }) {
  const navigate = useNavigate();
  const site = useSiteLabel();
  const rollers = useRollers();
  const { rows, footer, sort, query, search } = useTableView(rollers, {
    fields: (row) => [row.code, row.cableCode, row.span, site(row.siteId), row.requestId],
    values: { code: (row) => row.code, cable: (row) => row.cableCode, length: (row) => row.lengthM, installed: (row) => row.installedAt },
  });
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
          description="Open a row for the roller; the codes open its cable and the request it came from."
          label="Installation records"
          minWidth="min-w-[1040px]"
          toolbar={
            <TableToolbar count={`${footer.total} of ${rollers.length} records`}>
              <SearchField label="Search installation records" placeholder="Roller, cable, site or request" value={query} onChange={search} />
            </TableToolbar>
          }
          sort={sort}
          heads={[
            { label: 'Roller', sortKey: 'code' },
            { label: 'Cable', sortKey: 'cable' },
            { label: 'Span' },
            { label: 'Length', align: 'right', sortKey: 'length' },
            { label: 'Site' },
            { label: 'Installed', sortKey: 'installed', first: 'desc' },
            { label: 'Request' },
            { label: 'Actions', hidden: true, action: true },
          ]}
          footer={<TablePagination {...footer} range noun={['record', 'records']} />}
        >
          {!rows.length && <NoMatchRow columns={8} message={`No record matches "${query}".`} onClear={() => search('')} />}
          {rows.map((row) => (
            <tr key={row.key} className={ROW} onClick={() => navigate(rollerPath(row.key))}>
              <td className={TD}>
                <Link to={rollerPath(row.key)} onClick={(event) => event.stopPropagation()} className={`${CODE_LINK} font-mono`}>
                  {row.code}
                </Link>
              </td>
              <td className={TD}>
                {row.cableId ? (
                  <Link to={cablePath(row.cableId)} onClick={(event) => event.stopPropagation()} className={CODE_LINK}>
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
                  <Link to={requestPath(row.requestId)} onClick={(event) => event.stopPropagation()} className={`${CODE_LINK} font-mono`}>
                    {row.requestId}
                  </Link>
                ) : (
                  <span className="text-muted-foreground">{EMPTY_VALUE}</span>
                )}
              </td>
              <ActionCell>
                <RowAction label="Open roller" name={row.code} icon={ArrowRight} to={rollerPath(row.key)} />
              </ActionCell>
            </tr>
          ))}
        </TableCard>
      )}
    </div>
  );
}
