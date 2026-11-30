import { useEffect, useMemo, useRef, useState } from 'react';
import { MoreHorizontal, Plus, Search, SearchX, Tags, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useToast } from '@/contexts/ToastContext';
import { useUiMode } from '@/hooks/useUiMode';
import { formatAbsoluteMYT } from '@/lib/dateTime';
import { cn } from '@/lib/utils';
import { TAG_CFG, TAG_SCOPE_WORDS, type TagPlace } from '../config';
import { useCan, useTagState, useAssetDirectory } from '../hooks';
import { useSiteTagIds, useSites } from '@/features/sites/hooks';
import { SiteFilterSelect } from '@/features/sites/SiteFilter';
import { UnknownSiteNotice } from '@/features/sites/SiteNotices';
import { tagErrorMessage } from '../rules';
import { tagsApi } from '../store';
import { TagRelativeTime } from '../TagRelativeTime';
import { TagScopeChips } from '../TagScopeParts';
import { TagStatusBadge } from '../TagStatusBadge';
import { TagUsageLink } from '../TagUsageLink';
import type { TagRow, TagSortKey, TagSource, TagStatus } from '../types';
import { PlainHeader, SortHeader, TableEmpty, TableError, TableLoading, TablePagination, tagFieldClass } from './TableParts';

export type CatalogAction = 'create' | 'rename' | 'scope' | 'merge' | 'deactivate' | 'delete';

export interface CatalogQuery {
  q: string;
  source: TagSource | '';
  status: TagStatus | '';
  scope: TagPlace | '';
  /** Site register id (optional filter, tags used on that site). */
  site: string;
  sort: TagSortKey;
  dir: 'asc' | 'desc';
  page: number;
  size: number;
}

const SOURCES: TagSource[] = ['Starting list', 'User created', 'Device detected'];

function SearchField({ value, onCommit }: { value: string; onCommit: (value: string) => void }) {
  const [text, setText] = useState(value);
  const [previous, setPrevious] = useState(value);
  if (previous !== value) {
    setPrevious(value);
    setText(value);
  }
  const commit = useRef(onCommit);
  useEffect(() => {
    commit.current = onCommit;
  }, [onCommit]);
  useEffect(() => {
    if (text === value) return;
    const timer = setTimeout(() => commit.current(text), 220);
    return () => clearTimeout(timer);
  }, [text, value]);
  return (
    <div className="relative w-full sm:w-64">
      <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
      <input
        type="search"
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder="Search tags"
        aria-label="Search tags"
        className={cn(tagFieldClass, 'w-full pl-8 pr-7')}
      />
      {text && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => {
            setText('');
            onCommit('');
          }}
          className="absolute right-2 top-1/2 flex size-5 -translate-y-1/2 items-center justify-center text-muted-foreground hover:text-foreground"
        >
          <X className="size-3.5" />
        </button>
      )}
    </div>
  );
}

/** The Tags tab of Tag Management (US 02, section 4.4). */
export function TagCatalogTable({
  query,
  onQuery,
  onAction,
  onViewHistory,
  loadState,
}: {
  query: CatalogQuery;
  onQuery: (changes: Partial<Record<keyof CatalogQuery, string>>) => void;
  onAction: (action: CatalogAction, tagIds: string[]) => void;
  onViewHistory: (tagId: string) => void;
  loadState: { status: 'loading' | 'ready' | 'error'; message?: string; retry: () => void };
}) {
  const doc = useTagState();
  const directory = useAssetDirectory();
  const canManage = useCan('tagmanagement.edit');
  const { isTablet } = useUiMode();
  const { addToast } = useToast();
  const [selected, setSelected] = useState<string[]>([]);
  const result = useMemo(
    () =>
      tagsApi.listTags(
        query.q,
        { source: query.source || undefined, status: query.status || undefined, scope: query.scope || undefined },
        { key: query.sort, direction: query.dir },
      ),
    // The document identity changes on every write, so the list refreshes everywhere at once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [doc, directory, query.q, query.source, query.status, query.scope, query.sort, query.dir],
  );
  const { sites } = useSites();
  const siteMissing = Boolean(query.site) && !sites.some((site) => site.id === query.site);
  const siteTagIds = useSiteTagIds(siteMissing ? undefined : query.site || undefined);
  const matching = siteTagIds ? result.items.filter((row) => siteTagIds.has(row.id)) : result.items;
  const total = matching.length;
  const pages = Math.max(1, Math.ceil(total / query.size));
  const page = Math.min(query.page, pages);
  const rows = matching.slice((page - 1) * query.size, page * query.size);
  const liveIds = new Set(matching.map((row) => row.id));
  const selection = selected.filter((id) => liveIds.has(id));
  const filtered = Boolean(query.q || query.source || query.status || query.scope || siteTagIds);
  const showPending = TAG_CFG.approvalRequiredForNewFreeTextTags || doc.tags.some((tag) => tag.status === 'Pending');

  const sortBy = (field: TagSortKey) =>
    onQuery({ sort: field, dir: query.sort === field && query.dir === 'asc' ? 'desc' : 'asc' });

  const reactivate = async (row: TagRow) => {
    try {
      await tagsApi.setTagStatus(row.id, 'Active');
      addToast('success', `Reactivated ${row.name}.`);
    } catch (error) {
      addToast('error', tagErrorMessage(error));
    }
  };

  const decide = async (row: TagRow, approve: boolean) => {
    try {
      if (approve) await tagsApi.approveTag(row.id);
      else await tagsApi.rejectTag(row.id);
      addToast('success', approve ? `Approved ${row.name}.` : `Rejected ${row.name}.`);
    } catch (error) {
      addToast('error', tagErrorMessage(error));
    }
  };

  const pageIds = rows.map((row) => row.id);
  const allOnPage = pageIds.length > 0 && pageIds.every((id) => selection.includes(id));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <SearchField value={query.q} onCommit={(value) => onQuery({ q: value })} />
        <select aria-label="Source" value={query.source} onChange={(event) => onQuery({ source: event.target.value })} className={tagFieldClass}>
          <option value="">All sources</option>
          {SOURCES.map((source) => (
            <option key={source}>{source}</option>
          ))}
        </select>
        <select aria-label="Status" value={query.status} onChange={(event) => onQuery({ status: event.target.value })} className={tagFieldClass}>
          <option value="">All statuses</option>
          <option>Active</option>
          <option>Inactive</option>
          {showPending && <option>Pending</option>}
        </select>
        <select aria-label="Used on" value={query.scope} onChange={(event) => onQuery({ scope: event.target.value })} className={tagFieldClass}>
          <option value="">All scopes</option>
          {TAG_CFG.tagScopes.map((place) => (
            <option key={place} value={place}>
              {TAG_SCOPE_WORDS[place].label}
            </option>
          ))}
        </select>
        <SiteFilterSelect value={siteMissing ? undefined : query.site || undefined} onChange={(id) => onQuery({ site: id ?? '' })} className="w-auto" />
        {filtered && (
          <Button variant="ghost" size="sm" className="h-8 px-2.5 text-xs" onClick={() => onQuery({ q: '', source: '', status: '', scope: '', site: '' })}>
            Clear filters
          </Button>
        )}
      </div>

      <UnknownSiteNotice show={siteMissing} />

      <div className="flex min-h-8 flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground" role="status" aria-live="polite">
          {filtered ? `${total} of ${result.totalAll} tags` : `${result.totalAll} ${result.totalAll === 1 ? 'tag' : 'tags'}`}
        </p>
        {canManage && selection.length > 0 && (
          <div role="region" aria-label="Selected tags" className="flex items-center gap-2 text-xs">
            <span className="font-semibold">{selection.length} selected</span>
            <span title={selection.length < 2 ? 'Select two or more tags to merge.' : undefined}>
              <Button size="sm" variant="outline" className="h-8 px-3 text-xs" disabled={selection.length < 2} onClick={() => onAction('merge', selection)}>
                Merge selected
              </Button>
            </span>
            <Button size="sm" variant="ghost" className="h-8 px-2.5 text-xs" onClick={() => setSelected([])}>
              Clear
            </Button>
          </div>
        )}
      </div>

      <div className="flex flex-col overflow-hidden rounded-xl border border-border bg-card shadow-xs">
        {loadState.status === 'loading' ? (
          <TableLoading label="Loading tags" />
        ) : loadState.status === 'error' ? (
          <TableError message={loadState.message ?? 'Unable to load tags. Try again.'} onRetry={loadState.retry} />
        ) : result.totalAll === 0 ? (
          <TableEmpty
            icon={<Tags className="size-5" />}
            title="No tags yet. Create the first tag."
            action={
              canManage && (
                <Button size="sm" className="h-8 gap-1.5 px-3 text-xs" onClick={() => onAction('create', [])}>
                  <Plus className="size-3.5" />
                  Create tag
                </Button>
              )
            }
          />
        ) : total === 0 ? (
          <TableEmpty
            icon={<SearchX className="size-5" />}
            title="No tags match your search."
            action={
              <Button size="sm" variant="outline" className="h-8 px-3 text-xs" onClick={() => onQuery({ q: '', source: '', status: '', scope: '', site: '' })}>
                Clear filters
              </Button>
            }
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead className="border-b border-border bg-muted">
                  <tr>
                    {canManage && (
                      <th scope="col" className="w-10 px-2 py-2.5">
                        <div className={cn('mx-auto flex items-center justify-center', isTablet ? 'size-11' : 'size-7')}>
                          <Checkbox
                            aria-label="Select all tags on this page"
                            checked={allOnPage}
                            onCheckedChange={(checked) =>
                              setSelected((current) => (checked ? [...new Set([...current, ...pageIds])] : current.filter((id) => !pageIds.includes(id))))
                            }
                          />
                        </div>
                      </th>
                    )}
                    <SortHeader label="Name" field="name" sortKey={query.sort} direction={query.dir} onSort={sortBy} className="pl-4" />
                    <SortHeader label="Source" field="source" sortKey={query.sort} direction={query.dir} onSort={sortBy} />
                    <SortHeader label="Used on" field="scopes" sortKey={query.sort} direction={query.dir} onSort={sortBy} />
                    <SortHeader label="Assets" field="assets" sortKey={query.sort} direction={query.dir} onSort={sortBy} />
                    <SortHeader label="Events" field="events" sortKey={query.sort} direction={query.dir} onSort={sortBy} />
                    <SortHeader label="Status" field="status" sortKey={query.sort} direction={query.dir} onSort={sortBy} />
                    <SortHeader label="Last changed" field="updated" sortKey={query.sort} direction={query.dir} onSort={sortBy} />
                    <PlainHeader className="w-12">
                      <span className="sr-only">Actions</span>
                    </PlainHeader>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rows.map((row) => {
                    const isSelected = selection.includes(row.id);
                    return (
                      <tr key={row.id} data-tag-row={row.id} className={cn('h-12 transition-colors', isSelected ? 'bg-primary/10' : 'hover:bg-muted')}>
                        {canManage && (
                          <td className="relative px-2 py-2">
                            {isSelected && <div className="absolute inset-y-0 left-0 w-0.5 bg-primary" />}
                            <div className={cn('mx-auto flex items-center justify-center', isTablet ? 'size-11' : 'size-7')}>
                              <Checkbox
                                aria-label={`Select ${row.name}`}
                                checked={isSelected}
                                onCheckedChange={(checked) => setSelected((current) => (checked ? [...current, row.id] : current.filter((id) => id !== row.id)))}
                              />
                            </div>
                          </td>
                        )}
                        <td className="px-2 py-2 pl-4 text-sm font-semibold text-foreground">{row.name}</td>
                        <td className="px-2 py-2 text-muted-foreground">{row.source}</td>
                        <td className="px-2 py-2">
                          <TagScopeChips scopes={row.scopes} />
                        </td>
                        <td className="px-2 py-2">
                          <TagUsageLink kind="assets" tagId={row.id} tagName={row.name} count={row.assetCount} />
                        </td>
                        <td className="px-2 py-2">
                          <TagUsageLink kind="events" tagId={row.id} tagName={row.name} count={row.eventCount} />
                        </td>
                        <td className="px-2 py-2">
                          <TagStatusBadge status={row.status} />
                        </td>
                        <td className="px-2 py-2">
                          <Tooltip>
                            <TooltipTrigger render={<span className="inline-flex" tabIndex={0} aria-label={`Changed by ${row.updatedBy}, ${formatAbsoluteMYT(row.updatedAt)}`} />}>
                              <TagRelativeTime date={row.updatedAt} />
                            </TooltipTrigger>
                            <TooltipContent className="text-xs">
                              Changed by {row.updatedBy}, {formatAbsoluteMYT(row.updatedAt)}
                            </TooltipContent>
                          </Tooltip>
                        </td>
                        <td className="px-2 py-2 text-right">
                          <DropdownMenu>
                            <DropdownMenuTrigger
                              render={<Button variant="ghost" size="icon-sm" id={`tag-actions-${row.id}`} aria-label={`Actions for ${row.name}`} className={isTablet ? 'size-11' : 'size-8'} />}
                            >
                              <MoreHorizontal className="size-4" />
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-52 text-xs">
                              {canManage && row.status === 'Pending' && (
                                <>
                                  <DropdownMenuItem onClick={() => decide(row, true)}>Approve</DropdownMenuItem>
                                  <DropdownMenuItem onClick={() => decide(row, false)}>Reject</DropdownMenuItem>
                                  <DropdownMenuSeparator />
                                </>
                              )}
                              {canManage && (
                                <>
                                  <DropdownMenuItem onClick={() => onAction('rename', [row.id])}>Rename</DropdownMenuItem>
                                  <DropdownMenuItem onClick={() => onAction('scope', [row.id])}>Change where it is used</DropdownMenuItem>
                                  <DropdownMenuItem onClick={() => onAction('merge', [row.id])}>Merge into another tag</DropdownMenuItem>
                                  {row.status === 'Inactive' ? (
                                    <DropdownMenuItem onClick={() => reactivate(row)}>Reactivate</DropdownMenuItem>
                                  ) : (
                                    <DropdownMenuItem disabled={row.status === 'Pending'} onClick={() => onAction('deactivate', [row.id])}>
                                      Deactivate
                                    </DropdownMenuItem>
                                  )}
                                  <DropdownMenuItem onClick={() => onAction('delete', [row.id])}>Delete</DropdownMenuItem>
                                  <DropdownMenuSeparator />
                                </>
                              )}
                              <DropdownMenuItem onClick={() => onViewHistory(row.id)}>View history</DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <TablePagination
              page={page}
              pageSize={query.size}
              total={total}
              noun={['tag', 'tags']}
              onPage={(next) => onQuery({ page: String(next) })}
              onPageSize={(size) => onQuery({ size: String(size), page: '1' })}
            />
          </>
        )}
      </div>
    </div>
  );
}
