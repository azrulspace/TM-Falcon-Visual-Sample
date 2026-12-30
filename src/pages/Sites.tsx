import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { History, Plus } from 'lucide-react';
import { AccessDenied } from '@/components/common/AccessDenied';
import { PrototypeNotice } from '@/components/common/PrototypeNotice';
import { Button } from '@/components/ui/button';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';
import { SITE_MESSAGES } from '@/features/sites/config';
import { useCanManageSites, useSites, useSitesLoad } from '@/features/sites/hooks';
import { sortSites, type SiteSortKey } from '@/features/sites/rules';
import { sitesPreview } from '@/features/sites/store';
import { SitesTable } from '@/features/sites/SitesTable';
import { SiteHistoryDialog } from '@/features/sites/SiteHistoryDialog';
import { DeleteSiteDialog } from '@/features/sites/DeleteSiteDialog';
import type { Site } from '@/features/sites/types';

const SORT_KEYS: SiteSortKey[] = ['name', 'devices', 'assets', 'cables'];

/** Sites register (Settings, section 5.1). Visible to the roles in siteRoles. */
export default function Sites() {
  const canManage = useCanManageSites();
  const { sites, doc } = useSites();
  const [historyOpen, setHistoryOpen] = useState(false);
  const historyRef = useRef<HTMLButtonElement>(null);
  // The dialog keeps the row it was opened for, so it can close cleanly after the row is gone.
  const [deleteTarget, setDeleteTarget] = useState<Site | null>(null);
  const load = useSitesLoad();
  const { isTablet } = useUiMode();
  const navigate = useNavigate();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  // A created site is highlighted briefly after returning from the form.
  const [highlightId, setHighlightId] = useState((location.state as { highlightId?: string } | null)?.highlightId);

  useEffect(() => {
    document.title = 'Sites | Falcon';
  }, []);
  useEffect(() => {
    if (!highlightId) return;
    const timer = window.setTimeout(() => setHighlightId(undefined), 4000);
    return () => window.clearTimeout(timer);
  }, [highlightId]);

  if (!canManage) return <AccessDenied pageTitle="Sites" message={SITE_MESSAGES.accessDenied} />;

  const raw = params.get('sort') as SiteSortKey | null;
  const sortKey = raw && SORT_KEYS.includes(raw) ? raw : 'name';
  const direction = params.get('dir') === 'desc' ? 'desc' : 'asc';
  const sorted = sortSites(sites, sortKey, direction);
  const onSort = (key: SiteSortKey) => {
    const next = new URLSearchParams();
    next.set('sort', key);
    if (sortKey === key && direction === 'asc') next.set('dir', 'desc');
    setParams(next, { replace: true });
  };

  return (
    <div className="mx-auto w-full max-w-[1600px] pb-16">
      <div className="mb-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">Sites</h1>
            <PrototypeNotice available={sitesPreview} />
          </div>
          <p className="mt-1 max-w-2xl text-xs text-muted-foreground">A site is one area on the map, with its own devices, assets and cables. You can delete a site only when it is empty.</p>
        </div>
        <div className="flex items-center gap-2">
        <Button ref={historyRef} variant="outline" size="sm" className={cn('gap-1.5', isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs')} onClick={() => setHistoryOpen(true)}>
          <History className="size-3.5" />
          History
        </Button>
        <span title={sitesPreview ? undefined : SITE_MESSAGES.notAvailable}>
          <Button id="new-site-button" size="sm" disabled={!sitesPreview} onClick={() => navigate('/settings/sites/new')} className={cn('gap-1.5 font-semibold', isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs')}>
            <Plus className="size-3.5" />
            New site
          </Button>
        </span>
        </div>
      </div>
      <p className="mb-2 text-xs text-muted-foreground" role="status" aria-live="polite">
        {sites.length} {sites.length === 1 ? 'site' : 'sites'}
      </p>
      <SitesTable
        sites={sorted}
        sortKey={sortKey}
        direction={direction}
        onSort={onSort}
        highlightId={highlightId}
        canEdit={sitesPreview}
        loadState={load}
        onEdit={(site) => navigate(`/settings/sites/${encodeURIComponent(site.id)}/edit`)}
        onDelete={setDeleteTarget}
        onCreate={() => navigate('/settings/sites/new')}
      />
      <DeleteSiteDialog site={deleteTarget} onClose={() => setDeleteTarget(null)} />
      <SiteHistoryDialog
        open={historyOpen}
        onOpenChange={setHistoryOpen}
        title="Site history"
        entries={doc.audit}
        finalFocus={historyRef}
        // A deleted site keeps the name recorded in its last entry.
        nameFor={(id) => sites.find((site) => site.id === id)?.name ?? doc.audit.find((entry) => entry.siteId === id && entry.action === 'site.deleted')?.before?.split(',')[0] ?? 'Deleted site'}
      />
    </div>
  );
}
