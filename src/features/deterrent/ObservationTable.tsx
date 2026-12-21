import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { rollerPath } from '@/features/assets/paths';
import { ROW_STATIC, TD } from '@/features/threats/tabs/table';
import { CODE_LINK, TableCard } from '@/features/threats/tabs/TableCard';
import { formatEventDate } from '@/lib/dateTime';
import { EMPTY_VALUE } from '@/lib/utils';
import { ObservationBadge } from './badges';
import type { CrossingObservation, RollerRow } from './types';

/** The recorded effectiveness checks, newest first, with the empty line staging shows. */
export function ObservationTable({ observations, rollers, framed, emptyMessage = 'No effectiveness checks recorded yet.', emptyAction }: { observations: CrossingObservation[]; rollers: RollerRow[]; framed: boolean; emptyMessage?: string; /** What to do when the table is empty. */ emptyAction?: ReactNode }) {
  const byKey = new Map(rollers.map((row) => [row.key, row]));
  const rows = [...observations].sort((a, b) => b.observedAt.localeCompare(a.observedAt));
  return (
    <TableCard
      label="Effectiveness checks"
      framed={framed}
      minWidth="min-w-[960px]"
      heads={[{ label: 'Date' }, { label: 'Result' }, { label: 'Roller' }, { label: 'Cable span' }, { label: 'Animals', align: 'right' }, { label: 'Event' }, { label: 'Note' }, { label: 'By' }]}
    >
      {!rows.length && (
        <tr>
          <td colSpan={8} className="px-4 py-12 text-center text-muted-foreground">
            <div className="flex flex-col items-center gap-3">
              {emptyMessage}
              {emptyAction}
            </div>
          </td>
        </tr>
      )}
      {rows.map((item) => {
        const roller = byKey.get(item.rollerKey);
        return (
          <tr key={item.id} className={ROW_STATIC}>
            <td className={`${TD} text-foreground`}>{formatEventDate(item.observedAt)}</td>
            <td className={TD}>
              {item.phase === 'before' ? <span className="text-muted-foreground">Before installation</span> : <ObservationBadge status={item.status} />}
            </td>
            <td className={TD}>
              {roller ? (
                <Link to={rollerPath(roller.key)} className={`${CODE_LINK} font-mono`}>
                  {roller.code}
                </Link>
              ) : (
                <span className="text-muted-foreground">Deleted roller</span>
              )}
            </td>
            <td className={`${TD} text-foreground`}>{roller?.span ?? EMPTY_VALUE}</td>
            <td className={`${TD} text-right tabular-nums text-foreground`}>{item.animals}</td>
            <td className={TD}>
              {item.sourceEventId ? (
                <Link to={`/events/${item.sourceEventId}`} className={`${CODE_LINK} font-mono`}>
                  {item.sourceEventId}
                </Link>
              ) : (
                <span className="text-muted-foreground">{item.fromField ? 'Field team' : EMPTY_VALUE}</span>
              )}
            </td>
            <td className="min-w-48 max-w-72 px-4 py-2 text-foreground">
              {item.note}
              {(item.imageName || item.videoName) && <span className="block truncate text-muted-foreground">{[item.imageName, item.videoName].filter(Boolean).join(', ')}</span>}
            </td>
            <td className={`${TD} text-foreground`}>{item.by}</td>
          </tr>
        );
      })}
    </TableCard>
  );
}
