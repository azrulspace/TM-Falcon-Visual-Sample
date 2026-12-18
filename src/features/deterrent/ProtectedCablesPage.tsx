import { Link } from 'react-router-dom';
import { TablePagination } from '@/components/common/TableParts';
import { useSiteLabel } from '@/features/assets/hooks';
import { cablePath } from '@/features/assets/paths';
import { calendarDate } from '@/features/threats/calendarDate';
import { THREAT_MESSAGES } from '@/features/threats/config';
import { ROW_STATIC, TD } from '@/features/threats/tabs/table';
import { CODE_LINK, TableCard } from '@/features/threats/tabs/TableCard';
import { usePage } from '@/features/threats/tabs/usePage';
import { ThreatEmptyState } from '@/features/threats/ThreatEmptyState';
import { ThreatPageBar } from '@/features/threats/ThreatPageBar';
import { EMPTY_VALUE } from '@/lib/utils';
import { protectedCables } from './rules';
import { useRollers } from './store';

/** Protected cables: the spans that carry rollers, with how many, their total length and the last installation. */
export function ProtectedCablesPage({ description }: { description: string }) {
  const site = useSiteLabel();
  const cables = protectedCables(useRollers());
  const { rows, footer } = usePage(cables);

  return (
    <div className="flex flex-col gap-4">
      <ThreatPageBar description={description} meta={`${cables.length} protected ${cables.length === 1 ? 'span' : 'spans'}.`} />
      {!cables.length ? (
        <ThreatEmptyState title="No protected cables" message={THREAT_MESSAGES.noRollers} />
      ) : (
        <TableCard
          label="Protected cables"
          minWidth="min-w-[860px]"
          heads={[{ label: 'Cable' }, { label: 'Site' }, { label: 'Roller records' }, { label: 'Protected length', align: 'right' }, { label: 'Last installed' }, { label: 'Open request' }]}
          footer={<TablePagination {...footer} range noun={['span', 'spans']} />}
        >
          {rows.map((row) => (
            <tr key={row.cableId ?? row.cableCode} className={ROW_STATIC}>
              <td className={TD}>
                {row.cableId ? (
                  <Link to={cablePath(row.cableId)} className={CODE_LINK}>
                    {row.cableCode}
                  </Link>
                ) : (
                  row.cableCode
                )}
              </td>
              <td className={`${TD} text-foreground`}>{site(row.siteId)}</td>
              <td className={`${TD} tabular-nums text-foreground`}>{row.rollers}</td>
              <td className={`${TD} text-right tabular-nums text-foreground`}>{row.lengthM} m</td>
              <td className={`${TD} text-foreground`}>{calendarDate(row.lastInstalled)}</td>
              {/* A request starts from the place of an event. Its cable is known once the installation is recorded. */}
              <td className={`${TD} text-muted-foreground`}>{EMPTY_VALUE}</td>
            </tr>
          ))}
        </TableCard>
      )}
    </div>
  );
}
