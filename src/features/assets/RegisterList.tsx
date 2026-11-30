import { useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { MoreHorizontal, Pencil, RotateCcw, Trash2, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';
import { UnknownSiteNotice } from '@/features/sites/SiteNotices';
import { useRestore } from './actions';
import { CategoryBadge } from './CategoryBadge';
import { DeleteRecordDialog, type DeleteTarget } from './DeleteRecordDialog';
import { NO_STATE } from './config';
import { useAssetPermissions, useAssetsLoad, useFeatureStates, useSiteLabel } from './hooks';
import { ActiveDeletedSwitch, SearchField, SelectFilter } from './ListControls';
import type { RegisterTab } from './paths';
import { RecordTable, type RecordColumn } from './RecordTable';
import { RegisterShell } from './RegisterShell';
import { countLabel, hasListFilters, pageOf, type ListQuery, type ListSortKey } from './rules';
import { useListQuery } from './useListQuery';
import type { Asset, Cable } from './types';

type Row = Asset | Cable;
const PIN_LEFT = ['select', 'code'];
const PIN_RIGHT = ['actions'];
export type RegisterColumn<T> = RecordColumn<T, ListSortKey>;

/**
 * The list shared by the Asset and Cable tabs: Active and Deleted, search and filters kept in
 * the address, a sortable paged table and the row actions for editors.
 */
export function RegisterList<T extends Row>({
  tab,
  intro,
  noun,
  icon: Icon,
  categoryCodes,
  useRows,
  pathOf,
  onEdit,
  deleteTarget,
  restore,
  extraColumns,
  stateFilter = false,
  action,
  trailingColumns,
  filters,
  notices,
  bulk,
  rowMenu,
}: {
  tab: RegisterTab;
  intro: string;
  noun: [string, string];
  icon: LucideIcon;
  categoryCodes: readonly string[];
  /** A hook returning the records that match the query. */
  useRows: (query: ListQuery) => T[];
  pathOf: (id: string) => string;
  onEdit: (record: T) => void;
  deleteTarget: (record: T) => DeleteTarget;
  restore: (record: T) => Promise<unknown>;
  /** Columns shown between Category and Site. */
  extraColumns?: RegisterColumn<T>[];
  stateFilter?: boolean;
  action?: ReactNode;
  /** Columns shown after Feature state. */
  trailingColumns?: RegisterColumn<T>[];
  /** More filters in the filter bar. */
  filters?: (query: ListQuery, update: (patch: Partial<ListQuery>) => void) => ReactNode;
  /** Chips and notices under the filter bar. */
  notices?: (query: ListQuery, update: (patch: Partial<ListQuery>) => void) => ReactNode;
  /** The bulk action bar. Giving it adds row checkboxes for editors on the Active list. */
  bulk?: (selection: { ids: string[]; total: number; selectAll: () => void; clear: () => void }) => ReactNode;
  /** More items for the row menu, shown above Edit. */
  rowMenu?: (record: T) => ReactNode;
}) {
  const { query, unknownSite, update, onSort, clear, sites, featureStates, categoryOptions } = useListQuery(categoryCodes);
  const matches = useRows(query);
  const load = useAssetsLoad();
  const { canEdit } = useAssetPermissions();
  const site = useSiteLabel();
  const { label } = useFeatureStates();
  const { isTablet } = useUiMode();
  const navigate = useNavigate();
  const runRestore = useRestore();
  const [deleting, setDeleting] = useState<DeleteTarget | null>(null);
  // A change of filters starts a new selection. Paging and sorting keep it.
  const filterKey = [query.search, query.categories, query.siteId, query.featureState, query.status, query.tags, query.tagMatch, query.risk, query.tagged].join('|');
  const [selection, setSelection] = useState<{ key: string; ids: Set<string> }>({ key: filterKey, ids: new Set() });
  const selected = selection.key === filterKey ? selection.ids : new Set<string>();
  const select = (ids: Set<string>) => setSelection({ key: filterKey, ids });
  // Records deleted or filtered away since they were chosen drop out of the selection.
  const selectedIds = selected.size ? matches.filter((record) => selected.has(record.id)).map((record) => record.id) : [];
  const { rows, page } = pageOf(matches, query.page, query.pageSize);
  const deleted = query.status === 'deleted';
  const item = cn('cursor-pointer gap-2', isTablet && 'min-h-[44px] text-sm');

  const columns = useMemo(() => {
    const list: RegisterColumn<T>[] = [
      {
        key: 'code',
        label: 'Code',
        sort: 'code',
        className: 'w-[200px] min-w-[200px] max-w-[200px]',
        render: (record) => (
          <Link to={pathOf(record.id)} title={record.code} onClick={(event) => event.stopPropagation()} className="inline-block max-w-full truncate rounded align-middle font-mono font-semibold text-link hover:text-link-hover hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary">
            {record.code}
          </Link>
        ),
      },
      { key: 'name', label: 'Name', sort: 'name', render: (record) => record.name },
      { key: 'category', label: 'Category', sort: 'category', render: (record) => <CategoryBadge code={record.categoryCode} /> },
      ...(extraColumns ?? []),
      { key: 'site', label: 'Site', sort: 'site', render: (record) => site(record.siteId) },
      {
        key: 'featureState',
        label: 'Feature state',
        sort: 'featureState',
        render: (record) => <span className={record.featureStateCode ? undefined : 'text-muted-foreground'}>{label(record.featureStateCode)}</span>,
      },
      ...(trailingColumns ?? []),
    ];
    if (canEdit)
      list.push({
        key: 'actions',
        label: 'Actions',
        controls: true,
        className: 'w-28 min-w-28 text-right',
        render: (record) =>
          record.deleted ? (
            <Button variant="outline" size="sm" className={cn('gap-1.5', isTablet ? 'h-11 px-4 text-sm' : 'h-7 px-2.5 text-xs')} onClick={() => void runRestore(record.code, () => restore(record))}>
              <RotateCcw className="size-3.5" />
              Restore
            </Button>
          ) : (
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button variant="ghost" size="sm" aria-label={`Actions for ${record.code}`} className={cn('p-0 text-muted-foreground hover:text-foreground', isTablet ? 'size-11' : 'size-8')}>
                    <MoreHorizontal className="size-4" />
                  </Button>
                }
              />
              <DropdownMenuContent align="end" className="z-50 w-44 border border-border bg-popover text-xs">
                {rowMenu?.(record)}
                <DropdownMenuItem className={item} onClick={() => onEdit(record)}>
                  <Pencil className="size-3.5 text-muted-foreground" />
                  Edit
                </DropdownMenuItem>
                <DropdownMenuItem variant="destructive" className={item} onClick={() => setDeleting(deleteTarget(record))}>
                  <Trash2 className="size-3.5" />
                  Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ),
      });
    return list;
  }, [extraColumns, trailingColumns, rowMenu, pathOf, site, label, canEdit, isTablet, item, onEdit, deleteTarget, restore, runRestore]);

  return (
    <RegisterShell tab={tab} intro={intro} action={action}>
      <div className="space-y-3">
        <UnknownSiteNotice show={unknownSite} />
        <ActiveDeletedSwitch value={query.status} onChange={(status) => update({ status })} />
        <div className="flex flex-wrap items-center gap-2">
          <SearchField label="Search code or name" value={query.search} onChange={(search) => update({ search })} />
          <SelectFilter label="Category" value={query.categories[0] ?? ''} onChange={(code) => update({ categories: code ? [code] : [] })} options={[{ value: '', label: 'All categories' }, ...categoryOptions]} />
          <SelectFilter label="Site" value={query.siteId} onChange={(siteId) => update({ siteId })} options={[{ value: '', label: 'All sites' }, ...sites.map((entry) => ({ value: entry.id, label: entry.name }))]} />
          {stateFilter && (
            <SelectFilter
              label="Feature state"
              value={query.featureState}
              onChange={(featureState) => update({ featureState })}
              options={[{ value: '', label: 'All feature state' }, ...featureStates.map((state) => ({ value: state.code, label: state.name })), { value: NO_STATE, label: 'Not set' }]}
            />
          )}
          {filters?.(query, update)}
        </div>
        {notices?.(query, update)}
        <RecordTable
          pinLeft={PIN_LEFT.filter((id) => id !== 'select' || Boolean(bulk && canEdit && !deleted))}
          pinRight={canEdit ? PIN_RIGHT : []}
          label={`${deleted ? 'Deleted ' : ''}${noun[1]}`}
          rows={rows}
          columns={columns}
          sortKey={query.sort}
          direction={query.direction}
          onSort={onSort}
          onOpen={(record) => navigate(pathOf(record.id))}
          load={load}
          empty={
            hasListFilters(query)
              ? {
                  icon: <Icon className="size-5" />,
                  title: `No ${noun[1]} match your filters.`,
                  action: (
                    <Button variant="outline" size="sm" className={isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs'} onClick={clear}>
                      Clear filters
                    </Button>
                  ),
                }
              : { icon: <Icon className="size-5" />, title: deleted ? `No deleted ${noun[1]}.` : `No ${noun[1]} yet.` }
          }
          summary={countLabel(matches.length, noun[0], noun[1])}
          page={page}
          pageSize={query.pageSize}
          total={matches.length}
          noun={noun}
          onPage={(next) => update({ page: next })}
          onPageSize={(pageSize) => update({ pageSize })}
          selection={
            bulk && canEdit && !deleted
              ? {
                  selected: new Set(selectedIds),
                  label: (record) => record.code,
                  onToggle: (id) => {
                    const next = new Set(selected);
                    if (!next.delete(id)) next.add(id);
                    select(next);
                  },
                  onTogglePage: (ids, on) => {
                    const next = new Set(selected);
                    ids.forEach((id) => (on ? next.add(id) : next.delete(id)));
                    select(next);
                  },
                }
              : undefined
          }
        />
      </div>
      {bulk &&
        canEdit &&
        !deleted &&
        bulk({ ids: selectedIds, total: matches.length, selectAll: () => select(new Set(matches.map((record) => record.id))), clear: () => select(new Set()) })}
      <DeleteRecordDialog target={deleting} onClose={() => setDeleting(null)} />
    </RegisterShell>
  );
}
