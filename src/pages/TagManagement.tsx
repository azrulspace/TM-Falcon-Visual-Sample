import { useAssets } from '@/contexts/AssetsContext';
import { Skeleton } from '@/components/ui/skeleton';
import { PreviewNotice } from '@/features/tags/PreviewNotice';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { MoreHorizontal } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { StatusBadge } from '@/components/common/StatusBadge';
import { TagRelativeTime } from '@/features/tags/TagRelativeTime';
import { findDuplicate } from '@/features/tags/model';
import { TagDialogContent as DialogContent } from '@/features/tags/TagDialogContent';
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAppContext } from '@/contexts/AppContext';
import { useToast } from '@/contexts/ToastContext';
import { getRoleFromAccountLabel } from '@/lib/permissions';
import { formatAbsoluteMYT } from '@/lib/dateTime';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  mergeImpact,
  historicalTagName,
  tagPermissions,
  TAG_CONFIG,
  type Tag,
} from '@/features/tags/model';
import { tagStore, tagsPreview, useTagState } from '@/features/tags/store';

type Action = 'create' | 'rename' | 'deactivate' | 'delete' | 'merge' | null;
const selectClass =
  'h-10 rounded-md border border-border bg-background px-3 text-sm';
export default function TagManagement() {
  const { accountLabel } = useAppContext();
  const { isLoading, errorMessage, retryLoad } = useAssets();
  const actor = accountLabel || 'Admin';
  const capabilities = tagPermissions(getRoleFromAccountLabel(accountLabel));
  const allowed = capabilities.canViewManagement;
  const state = useTagState();
  const { addToast } = useToast();
  const [params, setParams] = useSearchParams();
  const [action, setAction] = useState<Action>(null);
  const [target, setTarget] = useState<Tag | null>(null);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [survivor, setSurvivor] = useState('');
  const tab = params.get('tab') === 'history' ? 'history' : 'tags';
  const search = params.get('q') || '';
  const source = params.get('source') || '';
  const status = params.get('status') || '';
  const types = [
    ...new Set(state.tags.flatMap((t) => (t.type ? [t.type] : []))),
  ];
  const historyAction = params.get('action') || '';
  const historyUser = params.get('user') || '';
  const from = params.get('from') || '';
  const to = params.get('to') || '';
  const requestedSort = params.get('sort');
  const sort =
    requestedSort &&
    ['name', 'assets', 'status', 'source'].includes(requestedSort)
      ? requestedSort
      : 'name';
  const direction = params.get('dir') === 'desc' ? 'desc' : 'asc';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const count = (id: string) =>
    Object.values(state.assignments).filter((items) =>
      items.some((a) => a.tagId === id),
    ).length;
  const update = (changes: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    if (!('page' in changes)) next.delete('page');
    setParams(next, { replace: true });
  };
  useEffect(() => {
    const title = document.title;
    document.title = 'Tag Management | Falcon';
    return () => {
      document.title = title;
    };
  }, []);
  const tags = tagStore.listTags({
    search,
    source: source as Tag['source'],
    status: status as Tag['status'],
    type: params.get('type') || undefined,
    sort: sort as 'name' | 'assets' | 'status' | 'source',
    descending: direction === 'desc',
  }).items;
  const history = state.audit.filter(
    (a) =>
      a.target === 'tag' &&
      (!params.get('tag') || a.tagId === params.get('tag')) &&
      (!search ||
        (a.tagName || '')
          .toLocaleLowerCase()
          .includes(search.toLocaleLowerCase())) &&
      (!historyAction || a.action === historyAction) &&
      (!historyUser || a.actor === historyUser) &&
      (!from ||
        new Date(a.time).toLocaleDateString('en-CA', {
          timeZone: 'Asia/Kuala_Lumpur',
        }) >= from) &&
      (!to ||
        new Date(a.time).toLocaleDateString('en-CA', {
          timeZone: 'Asia/Kuala_Lumpur',
        }) <= to),
  );
  const records = tab === 'tags' ? tags.length : history.length;
  const pageCount = Math.max(1, Math.ceil(records / 10));
  const actualPage = Math.min(page, pageCount);
  const selectedTags = state.tags.filter((t) => selected.includes(t.id));
  const impact = mergeImpact(state.assignments, selected);
  const openerRef = useRef<HTMLElement | null>(null);
  const createRef = useRef<HTMLButtonElement | null>(null);
  function rememberOpener(tagId?: string) {
    if (action) return;
    openerRef.current =
      (tagId ? document.getElementById('tag-actions-' + tagId) : null) ||
      (document.activeElement instanceof HTMLElement
        ? document.activeElement
        : createRef.current);
  }
  const begin = (next: Action, tag?: Tag) => {
    rememberOpener(tag?.id);

    setTarget(tag || null);
    setName(tag?.name || '');
    setError('');
    setAction(next);
  };
  const startMerge = (ids: string[]) => {
    rememberOpener(ids.length === 1 ? ids[0] : undefined);
    setSelected(ids);
    setSurvivor(ids[0] || '');
    setError('');
    setAction('merge');
  };
  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (saving || !capabilities.canManage) return;
    setSaving(true);
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => resolve()),
    );
    try {
      if (action === 'create') tagStore.create(name, actor);
      else if (action === 'rename' && target)
        tagStore.rename(target.id, name, actor);
      else if (action === 'deactivate' && target)
        tagStore.status(target.id, actor);
      else if (action === 'delete' && target) {
        tagStore.removeDefinition(target.id, actor);
        setSelected((ids) => ids.filter((id) => id !== target.id));
      } else if (action === 'merge') {
        tagStore.merge(selected, survivor, actor);
        setSelected([]);
      } else return;
      setAction(null);
      addToast('success', action === 'merge' ? 'Tags merged.' : 'Tag saved.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to save.');
    } finally {
      setSaving(false);
    }
  };
  function applyDirect(operation: () => void) {
    try {
      operation();
    } catch (error) {
      addToast(
        'error',
        error instanceof Error
          ? error.message
          : 'Unable to save. Please retry.',
      );
    }
  }
  if (!allowed)
    return (
      <div className="p-8">
        <h1 className="text-2xl font-semibold">Access denied</h1>
        <p className="text-sm text-muted-foreground mt-2">
          You do not have permission to view Tag Management.
        </p>
      </div>
    );
  return (
    <main className="w-full max-w-[1600px] mx-auto space-y-5 pb-16">
      <header className="flex flex-wrap justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Tag Management</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Manage tags used to describe assets.
          </p>
          {tagsPreview && (
            <p className="text-xs text-muted-foreground mt-2">
              <PreviewNotice />
            </p>
          )}
        </div>
        <span title={!tagsPreview ? 'Not available yet' : undefined}>
          <Button
            ref={createRef}
            disabled={!tagsPreview || !capabilities.canManage}
            onClick={() => begin('create')}
          >
            Create tag
          </Button>
        </span>
      </header>
      <Tabs
        value={tab}
        onValueChange={(value) =>
          setParams(value === 'history' ? { tab: 'history' } : {})
        }
      >
        <TabsList variant="line" aria-label="Tag management">
          <TabsTrigger value="tags">Tags</TabsTrigger>
          <TabsTrigger value="history">History</TabsTrigger>
        </TabsList>
      </Tabs>
      {isLoading ? (
        <Skeleton aria-label="Loading tags" className="h-32 w-full" />
      ) : errorMessage ? (
        <div role="alert">
          {errorMessage} <Button onClick={retryLoad}>Retry</Button>
        </div>
      ) : !tagsPreview ? (
        <div className="rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground">
          Tag data is not available yet. Saving is not connected yet.
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            <TagSearch
              initial={search}
              commit={(value) => update({ q: value })}
            />
            {tab === 'tags' && (
              <>
                {types.length > 0 && (
                  <select
                    aria-label="Type"
                    className={selectClass}
                    value={params.get('type') || ''}
                    onChange={(e) => update({ type: e.target.value })}
                  >
                    <option value="">All types</option>
                    {types.map((type) => (
                      <option key={type}>{type}</option>
                    ))}
                  </select>
                )}
                <select
                  aria-label="Source"
                  value={source}
                  onChange={(e) => update({ source: e.target.value })}
                  className={selectClass}
                >
                  <option value="">All sources</option>
                  <option>Starting list</option>
                  <option>User created</option>
                  <option>Device detected</option>
                </select>
                <select
                  aria-label="Status"
                  value={status}
                  onChange={(e) => update({ status: e.target.value })}
                  className={selectClass}
                >
                  <option value="">All statuses</option>
                  <option>Active</option>
                  <option>Inactive</option>
                  {TAG_CONFIG.requireApproval && <option>Pending</option>}
                </select>
              </>
            )}
            {tab === 'history' && (
              <>
                <select
                  className={selectClass}
                  aria-label="Action"
                  value={historyAction}
                  onChange={(e) => update({ action: e.target.value })}
                >
                  <option value="">All actions</option>
                  {[
                    ...new Set(
                      state.audit
                        .filter((a) => a.target === 'tag')
                        .map((a) => a.action),
                    ),
                  ].map((value) => (
                    <option key={value}>{value}</option>
                  ))}
                </select>
                <select
                  className={selectClass}
                  aria-label="User"
                  value={historyUser}
                  onChange={(e) => update({ user: e.target.value })}
                >
                  <option value="">All users</option>
                  {[
                    ...new Set(
                      state.audit
                        .filter((a) => a.target === 'tag')
                        .map((a) => a.actor),
                    ),
                  ].map((value) => (
                    <option key={value}>{value}</option>
                  ))}
                </select>
                <label className="text-xs">
                  From{' '}
                  <input
                    type="date"
                    className={selectClass}
                    value={from}
                    onChange={(e) => update({ from: e.target.value })}
                  />
                </label>
                <label className="text-xs">
                  To{' '}
                  <input
                    type="date"
                    className={selectClass}
                    value={to}
                    onChange={(e) => update({ to: e.target.value })}
                  />
                </label>
              </>
            )}
            {(params.get('tag') ||
              params.get('type') ||
              search ||
              source ||
              status ||
              historyAction ||
              historyUser ||
              from ||
              to) && (
              <Button
                variant="ghost"
                onClick={() =>
                  update({
                    q: '',
                    tag: '',
                    type: '',
                    source: '',
                    status: '',
                    action: '',
                    user: '',
                    from: '',
                    to: '',
                  })
                }
              >
                Clear filters
              </Button>
            )}
          </div>
          <div className="flex items-center justify-between">
            <p className="text-xs text-muted-foreground">
              {records} {tab === 'tags' ? 'tags' : 'changes'}
            </p>
            {tab === 'tags' &&
              capabilities.canManage &&
              selected.length >= 2 && (
                <div className="flex gap-2 items-center text-xs">
                  {selected.length} selected{' '}
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => startMerge(selected)}
                  >
                    Merge
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setSelected([])}
                  >
                    Clear
                  </Button>
                </div>
              )}
          </div>
          <div className="rounded-xl border border-border bg-card overflow-x-auto">
            {tab === 'tags' ? (
              <table className="w-full text-sm text-left">
                <thead className="text-xs text-muted-foreground border-b border-border">
                  <tr>
                    <th className="h-11 px-4 py-1">
                      <input
                        type="checkbox"
                        aria-label="Select all tags on this page"
                        checked={
                          tags.slice((actualPage - 1) * 10, actualPage * 10)
                            .length > 0 &&
                          tags
                            .slice((actualPage - 1) * 10, actualPage * 10)
                            .every((t) => selected.includes(t.id))
                        }
                        onChange={(e) => {
                          const ids = tags
                            .slice((actualPage - 1) * 10, actualPage * 10)
                            .map((t) => t.id);
                          setSelected(
                            e.target.checked
                              ? [...new Set([...selected, ...ids])]
                              : selected.filter((id) => !ids.includes(id)),
                          );
                        }}
                      />
                    </th>
                    {[
                      ['name', 'Name'],
                      ...(types.length ? [['type', 'Type']] : []),
                      ['source', 'Source'],
                      ['assets', 'Assets'],
                      ['status', 'Status'],
                    ].map(([key, label]) => (
                      <th
                        className="h-11 px-4 py-1 font-medium"
                        key={key}
                        aria-sort={
                          sort === key
                            ? direction === 'asc'
                              ? 'ascending'
                              : 'descending'
                            : 'none'
                        }
                      >
                        {key === 'type' ? (
                          label
                        ) : (
                          <button
                            onClick={() =>
                              update({
                                sort: key,
                                dir:
                                  sort === key && direction === 'asc'
                                    ? 'desc'
                                    : '',
                              })
                            }
                          >
                            {label}
                            {sort === key
                              ? direction === 'asc'
                                ? ' ↑'
                                : ' ↓'
                              : ''}
                          </button>
                        )}
                      </th>
                    ))}
                    <th className="h-11 px-4 py-1 font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {tags
                    .slice((actualPage - 1) * 10, actualPage * 10)
                    .map((tag) => (
                      <tr
                        key={tag.id}
                        className="border-b border-border last:border-0"
                      >
                        <td className="h-11 px-4 py-1">
                          <input
                            type="checkbox"
                            aria-label={`Select ${tag.name}`}
                            checked={selected.includes(tag.id)}
                            onChange={(e) =>
                              setSelected(
                                e.target.checked
                                  ? [...selected, tag.id]
                                  : selected.filter((id) => id !== tag.id),
                              )
                            }
                          />
                        </td>
                        <td className="h-11 px-4 py-1 font-medium">
                          {tag.name}
                        </td>
                        {types.length > 0 && (
                          <td className="h-11 px-4 py-1">{tag.type || '—'}</td>
                        )}
                        <td className="h-11 px-4 py-1">{tag.source}</td>
                        <td className="h-11 px-4 py-1">
                          <Link
                            className="text-primary underline"
                            to={`/assets/poles?site=ALL&tag=${encodeURIComponent(tag.id)}`}
                          >
                            {count(tag.id)}
                          </Link>
                        </td>
                        <td className="h-11 px-4 py-1">
                          <StatusBadge
                            status={tag.status}
                            className="[&>span]:text-foreground"
                          />
                        </td>
                        <td className="h-11 px-4 py-1">
                          <DropdownMenu>
                            <DropdownMenuTrigger
                              render={
                                <Button
                                  variant="ghost"
                                  size="icon-sm"
                                  id={'tag-actions-' + tag.id}
                                  aria-label={`Actions for ${tag.name}`}
                                />
                              }
                            >
                              <MoreHorizontal className="size-4" />
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              {capabilities.canManage && (
                                <>
                                  {tag.status === 'Pending' && (
                                    <>
                                      <DropdownMenuItem
                                        onClick={() =>
                                          applyDirect(() => {
                                            tagStore.approve(
                                              tag.id,
                                              actor,
                                              true,
                                            );
                                            addToast(
                                              'success',
                                              'Tag approved.',
                                            );
                                          })
                                        }
                                      >
                                        Approve
                                      </DropdownMenuItem>
                                      <DropdownMenuItem
                                        onClick={() =>
                                          applyDirect(() => {
                                            tagStore.approve(
                                              tag.id,
                                              actor,
                                              false,
                                            );
                                            addToast(
                                              'success',
                                              'Tag rejected.',
                                            );
                                          })
                                        }
                                      >
                                        Reject
                                      </DropdownMenuItem>
                                    </>
                                  )}
                                  <DropdownMenuItem
                                    onClick={() => begin('rename', tag)}
                                  >
                                    Rename
                                  </DropdownMenuItem>
                                  <DropdownMenuItem
                                    title={
                                      state.tags.length < 2
                                        ? 'Create another tag to merge.'
                                        : undefined
                                    }
                                    disabled={state.tags.length < 2}
                                    onClick={() => startMerge([tag.id])}
                                  >
                                    Merge into another tag
                                  </DropdownMenuItem>
                                  <DropdownMenuItem
                                    title={
                                      tag.status === 'Pending'
                                        ? 'Approve or reject this tag first.'
                                        : undefined
                                    }
                                    disabled={tag.status === 'Pending'}
                                    onClick={() => {
                                      if (tag.status === 'Active')
                                        begin('deactivate', tag);
                                      else
                                        applyDirect(() => {
                                          tagStore.status(tag.id, actor);
                                          addToast(
                                            'success',
                                            'Tag reactivated.',
                                            undefined,
                                            {
                                              action: {
                                                label: 'Undo',
                                                onClick: () =>
                                                  applyDirect(() => {
                                                    if (
                                                      tagStore
                                                        .listTags()
                                                        .items.find(
                                                          (item) =>
                                                            item.id === tag.id,
                                                        )?.status === 'Active'
                                                    )
                                                      tagStore.status(
                                                        tag.id,
                                                        actor,
                                                      );
                                                  }),
                                              },
                                            },
                                          );
                                        });
                                    }}
                                  >
                                    {tag.status === 'Active'
                                      ? 'Deactivate'
                                      : 'Reactivate'}
                                  </DropdownMenuItem>
                                  <DropdownMenuItem
                                    onClick={() => begin('delete', tag)}
                                  >
                                    Delete
                                  </DropdownMenuItem>
                                </>
                              )}
                              <DropdownMenuItem
                                onClick={() =>
                                  setParams({ tab: 'history', tag: tag.id })
                                }
                              >
                                View history
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            ) : (
              <table className="w-full text-sm text-left">
                <thead>
                  <tr>
                    {['When', 'User', 'Action', 'Tag', 'Before', 'After'].map(
                      (x) => (
                        <th
                          key={x}
                          className="h-11 px-4 py-1 text-xs text-muted-foreground"
                        >
                          {x}
                        </th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {history
                    .slice((actualPage - 1) * 10, actualPage * 10)
                    .map((a) => (
                      <tr className="border-t border-border" key={a.id}>
                        <td className="h-11 px-4 py-1">
                          {formatAbsoluteMYT(a.time)}
                          <div>
                            <TagRelativeTime date={a.time} />
                          </div>
                        </td>
                        <td className="h-11 px-4 py-1">{a.actor}</td>
                        <td className="h-11 px-4 py-1">{a.action}</td>
                        <td className="h-11 px-4 py-1">
                          {historicalTagName(state, a)}
                        </td>
                        <td className="h-11 px-4 py-1">{a.before || '—'}</td>
                        <td className="h-11 px-4 py-1">{a.after || '—'}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            )}
            {!records && (
              <p className="p-5 text-sm text-muted-foreground">
                {tab === 'history'
                  ? 'No changes yet'
                  : state.tags.length
                    ? 'No tags match your filters'
                    : 'No tags yet'}
              </p>
            )}
          </div>
          <div className="flex justify-end items-center gap-3 text-xs">
            <Button
              size="sm"
              variant="outline"
              disabled={actualPage <= 1}
              onClick={() => update({ page: String(actualPage - 1) })}
            >
              Previous
            </Button>
            <span>
              Page {actualPage} of {pageCount}
            </span>
            <Button
              size="sm"
              variant="outline"
              disabled={actualPage >= pageCount}
              onClick={() => update({ page: String(actualPage + 1) })}
            >
              Next
            </Button>
          </div>
        </>
      )}
      <Dialog
        open={action !== null}
        onOpenChange={(open) => {
          if (!open) setAction(null);
        }}
      >
        <DialogContent
          finalFocus={() =>
            openerRef.current?.isConnected &&
            openerRef.current !== document.body
              ? openerRef.current
              : createRef.current
          }
        >
          <DialogHeader>
            <DialogTitle>
              {action === 'create'
                ? 'Create tag'
                : action === 'rename'
                  ? 'Rename tag'
                  : action === 'deactivate'
                    ? 'Deactivate tag'
                    : action === 'delete'
                      ? 'Delete tag'
                      : 'Merge tags'}
            </DialogTitle>
          </DialogHeader>
          {(action === 'create' || action === 'rename') && (
            <>
              {target && (
                <p className="text-xs text-muted-foreground">
                  Current name: {target.name}. This changes the name on{' '}
                  {count(target.id)} assets.
                </p>
              )}
              <label className="text-sm">
                Name
                <input
                  autoFocus
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setError('');
                  }}
                  className="mt-2 w-full h-10 rounded-md border border-border bg-background px-3"
                />
              </label>
            </>
          )}
          {action === 'deactivate' && target && (
            <p className="text-sm">
              {target.name} will no longer be offered for new tagging.{' '}
              {count(target.id)} assets keep it.
            </p>
          )}
          {action === 'delete' && target && (
            <p className="text-sm">
              {count(target.id) && !TAG_CONFIG.allowDeleteInUse
                ? `${target.name} is used by ${count(target.id)} assets and cannot be deleted. Merge it into another tag or deactivate it.`
                : count(target.id)
                  ? `Delete ${target.name} and remove it from ${count(target.id)} assets? This cannot be undone.`
                  : `Delete ${target.name}? This cannot be undone.`}
            </p>
          )}
          {action === 'merge' && (
            <>
              {selected.length === 1 && (
                <label>
                  Merge with
                  <select
                    aria-label="Merge with"
                    className={selectClass}
                    value=""
                    onChange={(e) => setSelected([...selected, e.target.value])}
                  >
                    <option value="">Choose a tag</option>
                    {state.tags
                      .filter((t) => !selected.includes(t.id))
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                  </select>
                </label>
              )}
              <p className="text-sm">Choose the tag to keep:</p>
              <fieldset className="space-y-2">
                {selectedTags.map((t) => (
                  <label
                    key={t.id}
                    className="flex items-center gap-2 text-sm min-h-10"
                  >
                    <input
                      type="radio"
                      name="survivor"
                      checked={survivor === t.id}
                      onChange={() => setSurvivor(t.id)}
                    />
                    {t.name} ({count(t.id)} assets)
                  </label>
                ))}
              </fieldset>
              <p className="text-xs text-muted-foreground">
                {impact.affected} assets affected; {impact.duplicates} have more
                than one selected tag. The surviving tag will appear on{' '}
                {impact.resultingCount} assets.
              </p>
            </>
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}{' '}
              {findDuplicate(state.tags, name, target?.id) && (
                <button
                  className="underline"
                  onClick={() => {
                    setParams({ q: name.trim().replace(/\s+/g, ' ') });
                    setAction(null);
                  }}
                >
                  View existing tag
                </button>
              )}
            </p>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setAction(null)}>
              Cancel
            </Button>
            {action === 'delete' &&
            target &&
            count(target.id) > 0 &&
            !TAG_CONFIG.allowDeleteInUse ? (
              <>
                <Button
                  variant="outline"
                  onClick={() => begin('deactivate', target)}
                >
                  Deactivate
                </Button>
                <Button
                  onClick={() => {
                    startMerge([target.id]);
                  }}
                >
                  Merge into another tag
                </Button>
              </>
            ) : (
              <Button disabled={saving} onClick={save}>
                {saving
                  ? 'Saving…'
                  : error && !findDuplicate(state.tags, name, target?.id)
                    ? 'Retry'
                    : action === 'create'
                      ? 'Create tag'
                      : action === 'rename'
                        ? 'Rename tag'
                        : action === 'deactivate'
                          ? 'Deactivate'
                          : action === 'delete'
                            ? 'Delete tag'
                            : 'Merge tags'}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}

function TagSearch({
  initial,
  commit,
}: {
  initial: string;
  commit: (value: string) => void;
}) {
  const [value, setValue] = useState(initial);
  const [previous, setPrevious] = useState(initial);
  if (previous !== initial) {
    setPrevious(initial);
    setValue(initial);
  }
  const callback = useRef(commit);
  useEffect(() => {
    callback.current = commit;
  }, [commit]);
  useEffect(() => {
    if (value === initial) return;
    const timer = setTimeout(() => callback.current(value), 220);
    return () => clearTimeout(timer);
  }, [value, initial]);
  return (
    <input
      aria-label="Search tags"
      placeholder="Search tags"
      className={selectClass}
      value={value}
      onChange={(e) => setValue(e.target.value)}
    />
  );
}
