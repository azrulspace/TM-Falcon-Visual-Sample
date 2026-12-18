import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { MapPin } from 'lucide-react';
import { PlainHeader } from '@/components/common/TableParts';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';
import { dateLabel } from '../history/summary';
import { FAULT_TICKETS, type FaultTable } from './faultTickets';
import { cabinetPath, gapText, type ZoneTable } from './zones';

interface Column<Row> {
  label: string;
  value: (row: Row) => ReactNode;
  strong?: boolean;
  alert?: (row: Row) => boolean;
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
}) {
  const { isTablet } = useUiMode();
  const labelOf = (row: Row) => ('label' in row ? String(row.label) : row.id);
  const cells = (row: Row) =>
    columns.map((column) => (
      <td key={column.label} className={cn('px-2 text-right tabular-nums', column.alert?.(row) ? 'font-semibold text-destructive' : 'text-foreground', column.strong && 'font-semibold')}>
        {column.value(row)}
      </td>
    ));
  return (
    <section aria-label={title} className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
      <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
        <div className="flex items-center gap-1.5">
          <MapPin className="size-4 text-muted-foreground" />
          <h3 className="text-sm font-semibold text-foreground">{title}</h3>
        </div>
        <p className="text-xs text-muted-foreground">{assigned}</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px] border-collapse text-xs">
          <thead className="border-b border-border">
            <tr>
              <PlainHeader className="w-14 pl-4">Rank</PlainHeader>
              <PlainHeader className="w-60">Zone</PlainHeader>
              {columns.map((column) => (
                <PlainHeader key={column.label} className="whitespace-nowrap text-right">
                  {column.label}
                </PlainHeader>
              ))}
              <PlainHeader className="w-[26%] pl-4">{lastLabel}</PlainHeader>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((row, index) => {
              const extra = link?.(row);
              return (
                <tr key={row.id} aria-selected={selected === row.id} className={cn('hover:bg-muted', selected === row.id && 'bg-muted', isTablet ? 'h-11' : 'h-9')}>
                  <td className="pl-4 pr-2 tabular-nums text-muted-foreground">{index + 1}</td>
                  <td className="whitespace-nowrap px-2">
                    <button type="button" onClick={() => onSelect(row.id)} className={cn('rounded text-link hover:text-link-hover hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary', mono && 'font-mono')}>
                      {labelOf(row)}
                    </button>
                    {extra && (
                      <Link to={extra.to} aria-label={`${extra.label} ${labelOf(row)}`} className="ml-2 rounded text-muted-foreground hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary">
                        {extra.label}
                      </Link>
                    )}
                  </td>
                  {cells(row)}
                  <td className="whitespace-nowrap pl-4 pr-2 text-foreground">{row.last && dateLabel(row.last)}</td>
                </tr>
              );
            })}
            <tr className={isTablet ? 'h-11' : 'h-9'}>
              <td />
              <td className="px-2 text-muted-foreground">Unassigned</td>
              {cells(unassigned)}
              <td className="whitespace-nowrap pl-4 pr-2 text-muted-foreground">{reason}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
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
        { label: 'High', value: (row) => row.high, alert: (row) => row.high > 0 },
        { label: 'Medium', value: (row) => row.medium },
        { label: 'Low', value: (row) => row.low },
        { label: 'Repeats', value: (row) => row.repeats },
        { label: 'Typical gap', value: (row) => gapText(row.gap) },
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
        { label: 'Repeats', value: (row) => row.repeats },
        { label: 'Median restore', value: (row) => hours(row.median) },
        { label: 'Longest', value: (row) => hours(row.longest) },
        { label: 'Over a day', value: (row) => row.overDay, alert: (row) => row.overDay > 0 },
        { label: 'Services cut', value: (row) => row.services.toLocaleString('en-US') },
      ]}
    />
  );
}
