import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Plus, ShieldOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';
import { TAG_CFG, TAG_MESSAGES } from '@/features/tags/config';
import { useCan, useTagsLoad } from '@/features/tags/hooks';
import { PreviewNotice } from '@/features/tags/PreviewNotice';
import { tagsPreview } from '@/features/tags/store';
import { TagCatalogTable, type CatalogAction, type CatalogQuery } from '@/features/tags/management/TagCatalogTable';
import { TagManagementDialogs } from '@/features/tags/management/TagManagementDialogs';
import { TagHistoryTable, type HistoryQuery } from '@/features/tags/management/TagHistoryTable';
import type { AuditAction, TagSortKey } from '@/features/tags/types';

const SORT_KEYS: TagSortKey[] = ['name', 'source', 'assets', 'events', 'status', 'updated'];

function AccessDenied() {
  const navigate = useNavigate();
  return (
    <div className="flex w-full items-center justify-center p-6">
      <h1 className="sr-only">Tag Management</h1>
      <div className="w-full max-w-md space-y-3 rounded-xl border border-border bg-card p-6 text-center">
        <div className="mx-auto flex size-10 items-center justify-center rounded-lg border border-border bg-muted text-muted-foreground">
          <ShieldOff className="size-5" />
        </div>
        <h2 className="text-sm font-semibold text-foreground">Access denied</h2>
        <p className="text-xs text-muted-foreground">{TAG_MESSAGES.accessDenied}</p>
        <Button size="sm" variant="outline" onClick={() => navigate('/overview')} className="gap-1.5 text-xs">
          <ArrowLeft className="size-3.5" />
          Back to Overview
        </Button>
      </div>
    </div>
  );
}

/** Tag Management (US 02, TFV 334). Admin only by default (config tagManagementRoles). */
export default function TagManagement() {
  const canView = useCan('tagmanagement.view');
  const canManage = useCan('tagmanagement.edit');
  const { isTablet } = useUiMode();
  const [params, setParams] = useSearchParams();
  const load = useTagsLoad();
  const [pendingAction, setPendingAction] = useState<{ action: CatalogAction; ids: string[]; key: number } | null>(null);

  useEffect(() => {
    const title = document.title;
    document.title = 'Tag Management | Falcon';
    return () => {
      document.title = title;
    };
  }, []);

  const tab = params.get('tab') === 'history' ? 'history' : 'tags';
  const rawSort = params.get('sort') as TagSortKey | null;
  const query: CatalogQuery = {
    q: params.get('q') ?? '',
    source: (params.get('source') ?? '') as CatalogQuery['source'],
    status: (params.get('status') ?? '') as CatalogQuery['status'],
    sort: rawSort && SORT_KEYS.includes(rawSort) ? rawSort : 'name',
    dir: params.get('dir') === 'desc' ? 'desc' : 'asc',
    page: Math.max(1, Number(params.get('page')) || 1),
    size: TAG_CFG.pageSizeOptions.includes(Number(params.get('size')) as 10) ? Number(params.get('size')) : TAG_CFG.defaultPageSize,
  };

  const historyQuery: HistoryQuery = {
    action: (params.get('action') ?? '') as AuditAction | '',
    user: params.get('user') ?? '',
    from: params.get('from') ?? '',
    to: params.get('to') ?? '',
    tag: params.get('tag') ?? '',
    page: query.page,
    size: query.size,
  };

  const update = useCallback(
    (changes: Record<string, string>) => {
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          for (const [key, value] of Object.entries(changes)) {
            if (value) next.set(key, value);
            else next.delete(key);
          }
          if (!('page' in changes)) next.delete('page');
          return next;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  const openAction = (action: CatalogAction, ids: string[]) => setPendingAction({ action, ids, key: Date.now() });

  if (!canView) return <AccessDenied />;

  const tabButton = (value: 'tags' | 'history', label: string) => (
    <button
      type="button"
      role="tab"
      id={`tag-tab-${value}`}
      aria-selected={tab === value}
      aria-controls={`tag-panel-${value}`}
      onClick={() => setParams(value === 'history' ? { tab: 'history' } : {}, { replace: true })}
      className={cn(
        'flex cursor-pointer items-center whitespace-nowrap rounded-md font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary',
        isTablet ? 'h-11 px-3.5 text-sm' : 'h-8 px-3 text-xs',
        tab === value ? 'bg-card font-semibold text-foreground shadow-xs' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
      )}
    >
      {label}
    </button>
  );

  return (
    <div className="mx-auto w-full max-w-[1600px] pb-16">
      <div className="mb-4 flex flex-col gap-2">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-semibold tracking-tight text-foreground">Tag Management</h1>
              <PreviewNotice />
            </div>
            <p className="mt-1 max-w-2xl text-xs text-muted-foreground">Keep tags consistent across assets and events.</p>
          </div>
          {canManage && (
            <span title={!tagsPreview ? TAG_MESSAGES.notAvailable : undefined}>
              <Button
                id="create-tag-button"
                size="sm"
                disabled={!tagsPreview}
                onClick={() => openAction('create', [])}
                className={cn('gap-1.5 font-semibold', isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs')}
              >
                <Plus className="size-3.5" />
                Create tag
              </Button>
            </span>
          )}
        </div>
      </div>

      <div role="tablist" aria-label="Tag Management sections" className="mb-4 flex w-fit items-center gap-1 rounded-lg border border-border bg-muted p-0.5">
        {tabButton('tags', 'Tags')}
        {tabButton('history', 'History')}
      </div>

      {!tagsPreview ? (
        <div className="rounded-xl border border-border bg-card p-5 text-xs text-muted-foreground">Tag data is not available yet.</div>
      ) : tab === 'tags' ? (
        <div role="tabpanel" id="tag-panel-tags" aria-labelledby="tag-tab-tags">
          <TagCatalogTable
            query={query}
            onQuery={update}
            onAction={openAction}
            onViewHistory={(tagId) => setParams({ tab: 'history', tag: tagId }, { replace: true })}
            loadState={load}
          />
        </div>
      ) : (
        <div role="tabpanel" id="tag-panel-history" aria-labelledby="tag-tab-history">
          <TagHistoryTable query={historyQuery} onQuery={update} loadState={load} />
        </div>
      )}

      <TagManagementDialogs
        action={pendingAction}
        onClose={() => setPendingAction(null)}
        onSwitch={openAction}
        onFocusTag={(name) => setParams({ q: name }, { replace: true })}
        onViewHistory={() => setParams({ tab: 'history' }, { replace: true })}
      />
    </div>
  );
}
