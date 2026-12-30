import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardList, ImageOff } from 'lucide-react';
import { TablePagination } from '@/components/common/TableParts';
import { rollerPath } from '@/features/assets/paths';
import { ROW, TD } from '@/features/threats/tabs/table';
import { CODE_LINK, TableCard } from '@/features/threats/tabs/TableCard';
import { usePage } from '@/features/threats/tabs/usePage';
import { formatEventDate } from '@/lib/dateTime';
import { cn, EMPTY_VALUE } from '@/lib/utils';
import { ImpactBadge, SampleBadge } from './badges';
import { ObservationDetailDialog } from './dialogs';
import { impactResult } from './impact';
import type { CrossingObservation, RollerRow } from './types';
import { watchedText } from './watchedText';

/**
 * Every observation record, newest first, with all its details. A row opens the record with its photo.
 * The results of the Effectiveness pages are the averages of these rows.
 */
export function ObservationTable({ observations, rollers, title, description, emptyMessage = 'No observations recorded yet.', emptyAction, showRoller = true }: { observations: CrossingObservation[]; rollers: RollerRow[]; title?: string; description?: ReactNode; emptyMessage?: string; /** What to do when the table is empty. */ emptyAction?: ReactNode; /** Left out on the page of one roller. */ showRoller?: boolean }) {
  const byKey = new Map(rollers.map((row) => [row.key, row]));
  const [openId, setOpenId] = useState<string | null>(null);
  const { rows, footer } = usePage([...observations].sort((a, b) => b.observedAt.localeCompare(a.observedAt)));
  const opened = observations.find((item) => item.id === openId) ?? null;
  const heads = [{ label: 'Observed' }, ...(showRoller ? [{ label: 'Roller' }] : []), { label: 'Turned back', align: 'right' as const }, { label: 'Got across', align: 'right' as const }, { label: 'Watched for' }, { label: 'New damage' }, { label: 'Result' }, { label: 'Event' }, { label: 'Note' }, { label: 'Photo' }, { label: 'By' }];
  return (
    <>
      <TableCard title={title} icon={title ? ClipboardList : undefined} description={description} label={title ?? 'Observations'} minWidth="min-w-[1180px]" heads={heads} footer={rows.length ? <TablePagination {...footer} range noun={['observation', 'observations']} /> : undefined}>
        {!rows.length && (
          <tr>
            <td colSpan={heads.length} className="px-4 py-12 text-center text-muted-foreground">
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
            <tr key={item.id} className={ROW} onClick={() => setOpenId(item.id)}>
              <td className={TD}>
                <span className="flex flex-col items-start gap-1">
                  <button type="button" onClick={(event) => { event.stopPropagation(); setOpenId(item.id); }} className={CODE_LINK} aria-label={`Open the observation of ${formatEventDate(item.observedAt)}`}>
                    {formatEventDate(item.observedAt)}
                  </button>
                  {item.id.startsWith('SAMPLE') && <SampleBadge />}
                </span>
              </td>
              {showRoller && (
                <td className={TD}>
                  {roller ? (
                    <Link to={rollerPath(roller.key)} onClick={(event) => event.stopPropagation()} className={`${CODE_LINK} font-mono`}>
                      {roller.code}
                    </Link>
                  ) : (
                    <span className="text-muted-foreground">Deleted roller</span>
                  )}
                </td>
              )}
              <td className={`${TD} text-right font-mono font-semibold tabular-nums text-foreground`}>{item.turnedBack ?? EMPTY_VALUE}</td>
              <td className={`${TD} text-right font-mono font-semibold tabular-nums text-foreground`}>{item.animals}</td>
              <td className={`${TD} text-foreground`}>{item.minutes ? watchedText(item.minutes) : EMPTY_VALUE}</td>
              <td className={cn(TD, item.damage ? 'font-semibold text-destructive' : 'text-foreground')}>{item.damage === undefined ? EMPTY_VALUE : item.damage ? `${item.damage} found` : 'None'}</td>
              <td className={TD}>
                <ImpactBadge result={impactResult([item])} />
              </td>
              <td className={TD}>
                {item.sourceEventId ? (
                  <Link to={`/events/${item.sourceEventId}`} onClick={(event) => event.stopPropagation()} className={`${CODE_LINK} font-mono`}>
                    {item.sourceEventId}
                  </Link>
                ) : (
                  <span className="text-muted-foreground">{EMPTY_VALUE}</span>
                )}
              </td>
              <td className="min-w-48 max-w-72 px-4 py-2 text-foreground">{item.note || <span className="text-muted-foreground">{EMPTY_VALUE}</span>}</td>
              <td className={TD}>
                {item.photo ? (
                  <img src={item.photo} alt="Photo of this observation" className="h-10 w-14 rounded-md border border-border object-cover" />
                ) : (
                  <span className="flex h-10 w-14 items-center justify-center rounded-md bg-muted text-muted-foreground" title="No photo">
                    <ImageOff aria-hidden="true" className="size-3.5" strokeWidth={1.5} />
                    <span className="sr-only">No photo</span>
                  </span>
                )}
              </td>
              <td className={`${TD} text-foreground`}>{item.by}</td>
            </tr>
          );
        })}
      </TableCard>
      <ObservationDetailDialog observation={opened} roller={opened ? byKey.get(opened.rollerKey) : undefined} onClose={() => setOpenId(null)} />
    </>
  );
}
