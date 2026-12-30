import type { ReactNode } from 'react';
import { MapPin } from 'lucide-react';
import { Link } from 'react-router-dom';
import { BentoCard } from '@/components/common/Bento';
import { SearchField } from '@/components/common/SearchField';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';
import { dateLabel } from '../history/summary';
import { ROW, TD } from '../tabs/table';
import { ActionCell, CODE_LINK, NoMatchRow, RowAction, TableHeadRow, TableScroll, TableToolbar } from '../tabs/TableCard';
import type { SortValue } from '../tabs/tableRules';
import { useTableView } from '../tabs/usePage';
import { FAULT_TICKETS, type FaultTable } from './faultTickets';
import { cabinetPath, gapText, type ZoneTable } from './zones';

interface Column<Row> {
  label: string;
  value: (row: Row) => ReactNode;
  /** What the column sorts by when the cell text is not the value itself. */
  sort?: (row: Row) => SortValue;
  strong?: boolean;
  alert?: (row: Row) => boolean;
  /** What the column means, in a popover. */
  info?: string;
}

/** Fewer rows than this read at a glance, so a search box would only add noise. */
const SEARCH_FROM = 8;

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
  action,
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
  /** Where the zone code leads. */
  link?: (row: Row) => { label: string; to: string };
  info?: ReactNode;
  /** Level switch and other controls of the card. */
  action?: ReactNode;
}) {
  const { isTablet } = useUiMode();
  const labelOf = (row: Row) => ('label' in row ? String(row.label) : row.id);
  const view = useTableView(
    rows.map((row, index) => ({ row, rank: index + 1 })),
    {
      fields: ({ row }) => [labelOf(row)],
      values: { zone: ({ row }) => labelOf(row), last: ({ row }) => row.last, ...Object.fromEntries(columns.map((column) => [column.label, ({ row }: { row: Row }) => (column.sort ?? (column.value as (row: Row) => SortValue))(row)])) },
    },
  );
  const cells = (row: Row) =>
    columns.map((column) => (
      <td key={column.label} className={cn(TD, 'text-right tabular-nums', column.alert?.(row) ? 'font-semibold text-destructive' : 'text-foreground', column.strong && 'font-semibold')}>
        {column.value(row)}
      </td>
    ));
  return (
    <BentoCard flush title={title} icon={MapPin} description={assigned} headingLevel="h3" info={info} action={action}>
      {rows.length >= SEARCH_FROM && (
        <TableToolbar count={`${view.footer.total} of ${rows.length} places`}>
          <SearchField label={`Search ${title.toLowerCase()}`} placeholder="Name or code" value={view.query} onChange={view.search} />
        </TableToolbar>
      )}
      <TableScroll>
        <table aria-label={title} className="w-full min-w-[1080px] border-collapse text-xs">
          <TableHeadRow
            sort={view.sort}
            heads={[
              { label: 'Rank', className: 'w-14' },
              { label: 'Place', sortKey: 'zone' },
              ...columns.map((column) => ({ label: column.label, align: 'right' as const, info: column.info, sortKey: column.label })),
              { label: lastLabel, sortKey: 'last', first: 'desc' },
              { label: 'Actions', hidden: true, action: true },
            ]}
          />
          <tbody className="divide-y divide-border">
            {!view.rows.length && <NoMatchRow columns={columns.length + 4} message={view.query ? `No zone matches "${view.query}".` : 'No zone has an event in this choice.'} onClear={() => view.search('')} clearable={Boolean(view.query)} />}
            {view.rows.map(({ row, rank }) => {
              const extra = link?.(row);
              const active = selected === row.id;
              return (
                <tr key={row.id} aria-selected={active} onClick={() => onSelect(row.id)} className={cn(ROW, 'relative', active && 'bg-muted', isTablet && 'h-14')}>
                  <td className={cn(TD, 'relative tabular-nums text-muted-foreground')}>
                    {active && <span aria-hidden="true" className="absolute inset-y-0 left-0 w-0.5 bg-primary" />}
                    {rank}
                  </td>
                  <td className={cn(TD, 'font-semibold text-foreground', mono && 'font-mono')}>
                    {extra ? (
                      <Link to={extra.to} aria-label={`${extra.label}: ${labelOf(row)}`} onClick={(event) => event.stopPropagation()} className={CODE_LINK}>
                        {labelOf(row)}
                      </Link>
                    ) : (
                      labelOf(row)
                    )}
                  </td>
                  {cells(row)}
                  <td className={cn(TD, 'text-foreground')}>{row.last && dateLabel(row.last)}</td>
                  <ActionCell>
                    <RowAction label={active ? 'On the map' : 'Show on map'} name={labelOf(row)} icon={MapPin} onClick={() => onSelect(row.id)} />
                  </ActionCell>
                </tr>
              );
            })}
            <tr className={cn('h-12 bg-muted', isTablet && 'h-14')}>
              <td className={TD} />
              <td className={cn(TD, 'font-medium text-muted-foreground')}>No known place</td>
              {cells(unassigned)}
              <td colSpan={2} className={cn(TD, 'text-muted-foreground')}>{reason}</td>
            </tr>
          </tbody>
        </table>
      </TableScroll>
    </BentoCard>
  );
}

interface ZoneTableProps {
  title: string;
  reason: string;
  selected: string | null;
  mono?: boolean;
  onSelect: (id: string) => void;
  action?: ReactNode;
}

/** Events of one level: days, counts by priority, repeats and the typical gap. */
export function EventZoneTable({ table, cabinetLink, ...rest }: ZoneTableProps & { table: ZoneTable; cabinetLink?: string }) {
  return (
    <LevelTable
      {...rest}
      rows={table.rows}
      unassigned={table.unassigned}
      assigned={`${table.assigned} of ${table.total} events have a known place`}
      lastLabel="Last event"
      link={cabinetLink ? (row) => ({ label: cabinetLink, to: cabinetPath(row.cabinet!) }) : undefined}
      columns={[
        { label: 'Event days', value: (row) => row.days, strong: true, info: 'Days with at least one event here. Several events on one day count as one day.' },
        { label: 'Events', value: (row) => row.events },
        { label: 'High risk', value: (row) => row.high, alert: (row) => row.high > 0, info: 'Events of high priority, as the markers colour them.' },
        { label: 'Medium risk', value: (row) => row.medium },
        { label: 'Low risk', value: (row) => row.low },
        { label: 'Repeats', value: (row) => row.repeats, info: "An event day within 90 days of the zone's previous one." },
        { label: 'Typical gap', value: (row) => gapText(row.gap), sort: (row) => row.gap, info: 'The middle number of days between event days.' },
      ]}
    />
  );
}

/** Fault tickets of one level. */
export function FaultTicketTable({ table, cabinetLink, ...rest }: Omit<ZoneTableProps, 'reason'> & { table: FaultTable; cabinetLink?: string }) {
  const assigned = table.rows.reduce((sum, row) => sum + row.tickets, 0);
  const hours = (value: number) => `${value.toFixed(1)} h`;
  return (
    <LevelTable
      {...rest}
      rows={table.rows}
      unassigned={table.unassigned}
      reason={table.reason}
      assigned={`${assigned} of ${FAULT_TICKETS} tickets have a known place`}
      lastLabel="Last ticket"
      link={cabinetLink ? (row) => ({ label: cabinetLink, to: cabinetPath(row.id) }) : undefined}
      columns={[
        { label: 'Fault days', value: (row) => row.days, strong: true, info: 'Days with at least one ticket here. Several tickets on one day count as one day.' },
        { label: 'Tickets', value: (row) => row.tickets },
        { label: 'Tickets per year', value: (row) => row.perYear.toFixed(1), sort: (row) => row.perYear },
        { label: 'Repeats', value: (row) => row.repeats, info: 'A fault day within 90 days of the last one in the same cabinet or feeder.' },
        { label: 'Median restore', value: (row) => hours(row.median), sort: (row) => row.median },
        { label: 'Longest restore', value: (row) => hours(row.longest), sort: (row) => row.longest },
        { label: 'Restored after 24 h', value: (row) => row.overDay, alert: (row) => row.overDay > 0 },
        { label: 'Services cut', value: (row) => row.services.toLocaleString('en-US'), sort: (row) => row.services, info: "TM's #MASS, added up for each ticket." },
      ]}
    />
  );
}
