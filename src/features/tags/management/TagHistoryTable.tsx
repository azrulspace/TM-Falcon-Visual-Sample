import { Fragment, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, History, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatAbsoluteMYT } from '@/lib/dateTime';
import { cn } from '@/lib/utils';
import { useTagState } from '../hooks';
import { AUDIT_ACTION_LABELS, describeTag, filterAudit, getTagById, isTombstone } from '../rules';
import { TagRelativeTime } from '../TagRelativeTime';
import type { AuditAction, AuditEntry } from '../types';
import { PlainHeader, TableEmpty, TableError, TableLoading, TablePagination, tagFieldClass } from './TableParts';

const CATALOG_ACTIONS: AuditAction[] = ['tag.created', 'tag.renamed', 'tag.scope.changed', 'tag.merged', 'tag.deactivated', 'tag.reactivated', 'tag.deleted', 'tag.approved', 'tag.rejected'];

export interface HistoryQuery {
  action: AuditAction | '';
  user: string;
  from: string;
  to: string;
  tag: string;
  page: number;
  size: number;
}

function Empty() {
  return <span className="text-muted-foreground">None</span>;
}

/** The History tab of Tag Management (section 4.6). Read only. */
export function TagHistoryTable({
  query,
  onQuery,
  loadState,
}: {
  query: HistoryQuery;
  onQuery: (changes: Partial<Record<keyof HistoryQuery, string>>) => void;
  loadState: { status: 'loading' | 'ready' | 'error'; message?: string; retry: () => void };
}) {
  const doc = useTagState();
  const [expanded, setExpanded] = useState<string | null>(null);
  const catalog = useMemo(() => filterAudit(doc, { scope: 'tag' }), [doc]);
  const users = useMemo(() => [...new Set(catalog.map((entry) => entry.actor))].sort(), [catalog]);
  const entries = useMemo(
    () =>
      filterAudit(doc, {
        scope: 'tag',
        tagId: query.tag || undefined,
        actions: query.action ? [query.action] : undefined,
        actor: query.user || undefined,
        from: query.from || undefined,
        to: query.to || undefined,
      }),
    [doc, query.tag, query.action, query.user, query.from, query.to],
  );
  const pages = Math.max(1, Math.ceil(entries.length / query.size));
  const page = Math.min(query.page, pages);
  const rows = entries.slice((page - 1) * query.size, page * query.size);
  const filtered = Boolean(query.action || query.user || query.from || query.to || query.tag);
  const focusTag = query.tag ? getTagById(doc, query.tag) : undefined;

  const mergeScope = (entry: AuditEntry) => {
    const linked = doc.audit.filter((item) => item.mergeId === entry.mergeId);
    return { assets: linked.filter((item) => item.assetId).length, events: linked.filter((item) => item.eventId).length };
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-2 text-xs">
        <label className="space-y-1">
          <span className="block text-muted-foreground">Action</span>
          <select value={query.action} onChange={(event) => onQuery({ action: event.target.value })} className={tagFieldClass}>
            <option value="">All actions</option>
            {CATALOG_ACTIONS.map((action) => (
              <option key={action} value={action}>
                {AUDIT_ACTION_LABELS[action]}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1">
          <span className="block text-muted-foreground">User</span>
          <select value={query.user} onChange={(event) => onQuery({ user: event.target.value })} className={tagFieldClass}>
            <option value="">All users</option>
            {users.map((user) => (
              <option key={user}>{user}</option>
            ))}
          </select>
        </label>
        <label className="space-y-1">
          <span className="block text-muted-foreground">From</span>
          <input type="date" value={query.from} max={query.to || undefined} onChange={(event) => onQuery({ from: event.target.value })} className={tagFieldClass} />
        </label>
        <label className="space-y-1">
          <span className="block text-muted-foreground">To</span>
          <input type="date" value={query.to} min={query.from || undefined} onChange={(event) => onQuery({ to: event.target.value })} className={tagFieldClass} />
        </label>
        {filtered && (
          <Button variant="ghost" size="sm" className="h-8 px-2.5 text-xs" onClick={() => onQuery({ action: '', user: '', from: '', to: '', tag: '' })}>
            Clear filters
          </Button>
        )}
      </div>

      <div className="flex min-h-8 flex-wrap items-center gap-2 text-xs">
        <p className="text-muted-foreground" role="status" aria-live="polite">
          {entries.length} {entries.length === 1 ? 'change' : 'changes'}
        </p>
        {focusTag && (
          <span className="inline-flex h-7 items-center gap-1 rounded-full border border-border bg-card pl-2.5 pr-1.5">
            History for <strong>{focusTag.name}</strong>
            <button type="button" aria-label="Show history for all tags" onClick={() => onQuery({ tag: '' })} className="flex size-5 items-center justify-center rounded-full hover:bg-muted">
              <X className="size-3" />
            </button>
          </span>
        )}
      </div>

      <div className="flex flex-col overflow-hidden rounded-xl border border-border bg-card shadow-xs">
        {loadState.status === 'loading' ? (
          <TableLoading label="Loading history" />
        ) : loadState.status === 'error' ? (
          <TableError message={loadState.message ?? 'Unable to load history. Try again.'} onRetry={loadState.retry} />
        ) : entries.length === 0 ? (
          <TableEmpty icon={<History className="size-5" />} title="No changes yet." />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead className="border-b border-border bg-muted">
                  <tr>
                    <PlainHeader className="pl-4">When</PlainHeader>
                    <PlainHeader>User</PlainHeader>
                    <PlainHeader>Action</PlainHeader>
                    <PlainHeader>Tag</PlainHeader>
                    <PlainHeader>Before</PlainHeader>
                    <PlainHeader>After</PlainHeader>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rows.map((entry) => {
                    const tag = entry.tagId ? getTagById(doc, entry.tagId) : undefined;
                    const isMerge = entry.action === 'tag.merged' && entry.mergeId;
                    const open = expanded === entry.id;
                    const scope = isMerge ? mergeScope(entry) : null;
                    return (
                      <Fragment key={entry.id}>
                        <tr className="h-12 hover:bg-muted">
                          <td className="px-2 py-2 pl-4 whitespace-nowrap">
                            <div className="text-foreground">{formatAbsoluteMYT(entry.at)}</div>
                            <TagRelativeTime date={entry.at} />
                          </td>
                          <td className="px-2 py-2">{entry.actor}</td>
                          <td className="px-2 py-2">
                            {isMerge ? (
                              <button
                                type="button"
                                aria-expanded={open}
                                aria-controls={`merge-${entry.id}`}
                                onClick={() => setExpanded(open ? null : entry.id)}
                                className="inline-flex items-center gap-1 rounded text-link outline-none hover:text-link-hover focus-visible:ring-1 focus-visible:ring-primary"
                              >
                                {open ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
                                {AUDIT_ACTION_LABELS[entry.action]}
                              </button>
                            ) : (
                              AUDIT_ACTION_LABELS[entry.action]
                            )}
                          </td>
                          <td className={cn('px-2 py-2 font-semibold', tag && isTombstone(tag) && 'font-normal text-muted-foreground line-through')}>
                            {tag && isTombstone(tag) ? (entry.tagName ?? tag.name) : describeTag(doc, entry.tagId, entry.tagName)}
                          </td>
                          <td className="px-2 py-2">{entry.before || <Empty />}</td>
                          <td className="px-2 py-2">{entry.after || <Empty />}</td>
                        </tr>
                        {isMerge && open && scope && (
                          <tr id={`merge-${entry.id}`} className="bg-muted">
                            <td colSpan={6} className="px-4 py-3 text-muted-foreground">
                              {scope.assets} {scope.assets === 1 ? 'asset' : 'assets'} and {scope.events} {scope.events === 1 ? 'event' : 'events'} moved to {entry.after}. Merge id{' '}
                              <span className="font-mono text-foreground">{entry.mergeId}</span>.
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <TablePagination
              page={page}
              pageSize={query.size}
              total={entries.length}
              noun={['change', 'changes']}
              onPage={(next) => onQuery({ page: String(next) })}
              onPageSize={(size) => onQuery({ size: String(size), page: '1' })}
            />
          </>
        )}
      </div>
    </div>
  );
}
