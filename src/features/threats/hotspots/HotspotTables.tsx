import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, MapPin } from 'lucide-react';
import { BentoCard } from '@/components/common/Bento';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';
import { dateLabel } from '../history/summary';
import { ROW, TD } from '../tabs/table';
import { TableHeadRow } from '../tabs/TableCard';
import { FAULT_TICKETS, type FaultTable } from './faultTickets';
import { cabinetPath, gapText, type ZoneTable } from './zones';

interface Column<Row> {
  label: string;
  value: (row: Row) => ReactNode;
  strong?: boolean;
  alert?: (row: Row) => boolean;
  /** What the column means, in a popover. */
  info?: string;
}

/** One level as a ranked table, with the unassigned records in the last row. */
function LevelTable<Row extends { id: string; last: string | null }>({
  title,
  assigned,
  columns,
  rows,
  unassigned,
  reason,
  lastLabel,
  selected,
  mono,
  onSelect,
  link,
  info,
}: {
  title: string;
  assigned: string;
  columns: ReadonlyArray<Column<Row>>;
  rows: readonly Row[];
  unassigned: Row;
  reason: string;
  lastLabel: string;
  selected: string | null;
  mono?: boolean;
  onSelect: (id: string) => void;
  /** A link beside the zone name. */
  link?: (row: Row) => { label: string; to: string };
  info?: ReactNode;
}) {
  const { isTablet } = useUiMode();
  const labelOf = (row: Row) => ('label' in row ? String(row.label) : row.id);
  const cells = (row: Row) =>
    columns.map((column) => (
      <td key={column.label} className={cn(TD, 'text-right tabular-nums', column.alert?.(row) ? 'font-semibold text-destructive' : 'text-foreground', column.strong && 'font-semibold')}>
        {column.value(row)}
      </td>
    ));
  return (
    <BentoCard flush title={title} icon={MapPin} description={assigned} headingLevel="h3" info={info}>
      <div className="overflow-x-auto overscroll-x-contain">
        <table aria-label={title} className="w-full min-w-[960px] border-collapse text-xs">
          <TableHeadRow heads={[{ label: 'Rank', className: 'w-14' }, { label: 'Zone', className: 'w-60' }, ...columns.map((column) => ({ label: column.label, align: 'right' as const, info: column.info })), { label: lastLabel, className: 'w-[22%]' }]} />
          <tbody className="divide-y divide-border">
            {rows.map((row, index) => {
              const extra = link?.(row);
              const active = selected === row.id;
              return (
                <tr key={row.id} aria-selected={active} onClick={() => onSelect(row.id)} className={cn(ROW, 'relative', active && 'bg-muted', isTablet && 'h-14')}>
                  <td className={cn(TD, 'relative tabular-nums text-muted-foreground')}>
                    {active && <span aria-hidden="true" className="absolute inset-y-0 left-0 w-0.5 bg-primary" />}
                    {index + 1}
                  </td>
                  <td className={TD}>
                    <button
                      type="button"
                      aria-pressed={active}
                      onClick={(event) => {
                        event.stopPropagation();
                        onSelect(row.id);
                      }}
                      className={cn('rounded font-semibold text-foreground hover:text-link hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary', mono && 'font-mono')}
                    >
                      {labelOf(row)}
                    </button>
                    {extra && (
                      <Link
                        to={extra.to}
                        onClick={(event) => event.stopPropagation()}
                        aria-label={`${extra.label} ${labelOf(row)}`}
                        className="ml-2 inline-flex items-center gap-0.5 rounded text-link hover:text-link-hover hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary"
                      >
                        {extra.label}
                        <ChevronRight aria-hidden="true" className="size-3" />
                      </Link>
                    )}
                  </td>
                  {cells(row)}
                  <td className={cn(TD, 'text-foreground')}>{row.last && dateLabel(row.last)}</td>
                </tr>
              );
            })}
            <tr className={cn('h-12 bg-muted', isTablet && 'h-14')}>
              <td className={TD} />
              <td className={cn(TD, 'font-medium text-muted-foreground')}>Unassigned</td>
              {cells(unassigned)}
              <td className={cn(TD, 'whitespace-normal text-muted-foreground')}>{reason}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </BentoCard>
  );
}

interface ZoneTableProps {
  title: string;
  reason: string;
  selected: string | null;
  mono?: boolean;
  onSelect: (id: string) => void;
}

/** Events of one level: days, counts by priority, repeats and the typical gap. */
export function EventZoneTable({ table, cabinetLink, ...rest }: ZoneTableProps & { table: ZoneTable; cabinetLink?: string }) {
  return (
    <LevelTable
      {...rest}
      rows={table.rows}
      unassigned={table.unassigned}
      assigned={`${table.assigned} of ${table.total} events assigned`}
      lastLabel="Last event"
      link={cabinetLink ? (row) => ({ label: cabinetLink, to: cabinetPath(row.cabinet!) }) : undefined}
      columns={[
        { label: 'Event days', value: (row) => row.days, strong: true },
        { label: 'Events', value: (row) => row.events },
        { label: 'High', value: (row) => row.high, alert: (row) => row.high > 0, info: 'Events of high priority, as the markers colour them.' },
        { label: 'Medium', value: (row) => row.medium },
        { label: 'Low', value: (row) => row.low },
        { label: 'Repeats', value: (row) => row.repeats, info: "An event day within 90 days of the zone's previous one." },
        { label: 'Typical gap', value: (row) => gapText(row.gap), info: 'The middle number of days between event days.' },
      ]}
    />
  );
}

/** Fault tickets of one level. */
export function FaultTicketTable({ table, ...rest }: Omit<ZoneTableProps, 'reason'> & { table: FaultTable }) {
  const assigned = table.rows.reduce((sum, row) => sum + row.tickets, 0);
  const hours = (value: number) => `${value.toFixed(1)} h`;
  return (
    <LevelTable
      {...rest}
      rows={table.rows}
      unassigned={table.unassigned}
      reason={table.reason}
      assigned={`${assigned} of ${FAULT_TICKETS} tickets assigned`}
      lastLabel="Last ticket"
      columns={[
        { label: 'Event days', value: (row) => row.days, strong: true },
        { label: 'Tickets', value: (row) => row.tickets },
        { label: 'Per year', value: (row) => row.perYear.toFixed(1) },
        { label: 'Repeats', value: (row) => row.repeats, info: 'A fault day within 90 days of the last one in the same cabinet or feeder.' },
        { label: 'Median restore', value: (row) => hours(row.median) },
        { label: 'Longest', value: (row) => hours(row.longest) },
        { label: 'Over a day', value: (row) => row.overDay, alert: (row) => row.overDay > 0 },
        { label: 'Services cut', value: (row) => row.services.toLocaleString('en-US'), info: "TM's #MASS, added up for each ticket." },
      ]}
    />
  );
}
