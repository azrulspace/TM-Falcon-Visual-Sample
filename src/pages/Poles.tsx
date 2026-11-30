import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { X } from 'lucide-react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { useAssets } from '@/contexts/AssetsContext';
import { useAppContext } from '@/contexts/AppContext';
import { useToast } from '@/contexts/ToastContext';
import { PolesPageHeader } from '@/components/assets/PolesPageHeader';
import { AssetsModuleTabs } from '@/components/assets/AssetsModuleTabs';
import { PolesKpiStrip, type PoleKpiKey } from '@/components/assets/PolesKpiStrip';
import { PolesToolbar } from '@/components/assets/PolesToolbar';
import { PolesTableView } from '@/components/assets/PolesTableView';
import { PolesMapView } from '@/components/assets/PolesMapView';
import { PolesDeletedView } from '@/components/assets/PolesDeletedView';
import { PolesBulkActionBar } from '@/components/assets/PolesBulkActionBar';
import { RegisterPoleDialog } from '@/components/assets/RegisterPoleDialog';
import { RelocatePoleDialog } from '@/components/assets/dialogs/RelocatePoleDialog';
import { EditPoleDialog } from '@/components/assets/dialogs/EditPoleDialog';
import { DeletePoleDialog } from '@/components/assets/dialogs/DeletePoleDialog';
import {
  filterPoles,
  sortPoles,
  getPoleKpiCounts,
  getPoleStatusTabCounts,
  parsePolesUrlState,
  buildPolesSearchParams,
  exportPolesToCsv,
} from '@/data/poleSelectors';
import { getServerNow } from '@/lib/dateTime';
import { TAG_CFG } from '@/features/tags/config';
import { tagsPreview, useTagState } from '@/features/tags/store';
import { assetLinksOf, matchesTags, parseTagParam, resolveUrlTagIds, tagPermissions, taggedAssetIds } from '@/features/tags/rules';
import { BulkTagsDialog } from '@/features/tags/asset/BulkTagsDialog';
import { TagFilter, TagFilterChips, UnknownTagsNotice } from '@/features/tags/TagFilter';
import { PreviewNotice } from '@/features/tags/PreviewNotice';
import { useSiteIdFilter } from '@/features/sites/useSiteIdFilter';
import { SiteScopeNote, UnknownSiteNotice } from '@/features/sites/SiteNotices';
import { getRoleFromAccountLabel } from '@/lib/permissions';
import type {
  PoleFilterState,
  PoleSortKey,
  PoleSortDir,
  PoleWithRelations,
} from '@/types/assets';

/** Tag filter ids from the URL (`tags`, or the older repeated `tag`). */
function readTagIds(params: URLSearchParams): string[] {
  if (!tagsPreview) return [];
  return [...new Set([...parseTagParam(params.get('tags')), ...params.getAll('tag')])];
}

function readTagMode(params: URLSearchParams): 'any' | 'all' {
  const value = params.get('tagMatch');
  return value === 'all' || value === 'any' ? value : TAG_CFG.assetFilterMatchDefault;
}

export default function Poles() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { selectedSite, accountLabel } = useAppContext();
  const tagState = useTagState();
  const [tagIds, setTagIds] = useState<string[]>(() => readTagIds(searchParams));
  const [tagMode, setTagMode] = useState<'any' | 'all'>(() => readTagMode(searchParams));
  // `tagged=any` keeps only assets that have at least one tag (linked from a site).
  const [taggedOnly, setTaggedOnly] = useState(() => tagsPreview && searchParams.get('tagged') === 'any');
  // Unknown and deleted ids are ignored with a notice, merged ids follow the survivor.
  const urlTags = useMemo(() => resolveUrlTagIds(tagState, tagIds), [tagState, tagIds]);
  const [bulkTags, setBulkTags] = useState<{operation:'add'|'remove';assets:string[]} | null>(null);
  const {
    sites,
    poles,
    cableSpans,
    capabilities,
    permissions,
    hasTestFlag,
    isLoading,
    isRefreshing,
    errorMessage,
    recentlyCreatedId,
    refreshAssets,
    retryLoad,
    restorePole,
  } = useAssets();
  const { addToast } = useToast();

  const initial = useMemo(
    () => parsePolesUrlState(searchParams, selectedSite),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );
  // Queries this page wrote that the router may still be delivering, and the last one it saw.
  const writtenQueries = useRef(new Set([searchParams.toString()]));
  const lastWrittenQuery = useRef(searchParams.toString());
  const seenQuery = useRef(searchParams.toString());

  const [filters, setFilters] = useState<PoleFilterState>(initial.filters);
  const [sortKey, setSortKey] = useState<PoleSortKey>(initial.sortKey);
  const [sortDir, setSortDir] = useState<PoleSortDir>(initial.sortDir);
  const [currentPage, setCurrentPage] = useState<number>(initial.page);
  const [rowsPerPage, setRowsPerPage] = useState<number>(initial.limit);
  const [selectedPoleId, setSelectedPoleId] = useState<string | null>(initial.selectedPoleId);
  const [activeKpi, setActiveKpi] = useState<PoleKpiKey | null>(
    (initial.activeKpi as PoleKpiKey) || null
  );
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isRegisterOpen, setIsRegisterOpen] = useState(false);
  const [relocateTargetPole, setRelocateTargetPole] = useState<PoleWithRelations | null>(null);
  const [editTargetPole, setEditTargetPole] = useState<PoleWithRelations | null>(null);
  const [deleteTargetPole, setDeleteTargetPole] = useState<PoleWithRelations | null>(null);


  const siteFilter = useSiteIdFilter(filters.site, (site) => {
    setFilters((prev) => ({ ...prev, site }));
    setCurrentPage(1);
  });

  // Sync site filter when header site dropdown changes
  const prevHeaderSiteRef = useRef(selectedSite);
  useEffect(() => {
    if (prevHeaderSiteRef.current !== selectedSite) {
      prevHeaderSiteRef.current = selectedSite;
      setFilters((prev) => ({ ...prev, site: selectedSite }));
      setCurrentPage(1);
    }
  }, [selectedSite]);

  // Sync state -> URL query string + sessionStorage
  useEffect(() => {
    const params = buildPolesSearchParams({
      filters,
      sortKey,
      sortDir,
      page: currentPage,
      limit: rowsPerPage,
      selectedPoleId,
      activeKpi,
      defaultSite: selectedSite,
    });
    if (tagIds.length) params.set('tags', tagIds.join(','));
    if (tagIds.length && tagMode !== TAG_CFG.assetFilterMatchDefault) params.set('tagMatch', tagMode);
    siteFilter.write(params);
    if (taggedOnly) params.set('tagged', 'any');
    const current = searchParams.toString();
    const changed = current !== seenQuery.current;
    seenQuery.current = current;
    // Once the router has caught up, older writes no longer need remembering.
    if (current === lastWrittenQuery.current) writtenQueries.current = new Set([current]);
    if (changed && !writtenQueries.current.has(current)) {
      // The URL changed from outside this page state (a tag count link, for example): follow it.
      lastWrittenQuery.current = current;
      writtenQueries.current = new Set([current]);
      const next = parsePolesUrlState(searchParams, selectedSite);
      const linkedSite = siteFilter.nameFor(searchParams);
      setFilters(linkedSite ? { ...next.filters, site: linkedSite } : next.filters);
      setCurrentPage(next.page);
      setActiveKpi((next.activeKpi as PoleKpiKey) || null);
      setTagIds(readTagIds(searchParams));
      setTagMode(readTagMode(searchParams));
      setTaggedOnly(tagsPreview && searchParams.get('tagged') === 'any');
      setSelectedIds(new Set());
      return;
    }
    if (params.toString() !== window.location.search.slice(1)) {
      lastWrittenQuery.current = params.toString();
      writtenQueries.current.add(params.toString());
      setSearchParams(params, { replace: true });
    }
    const fullUrl =
      window.location.pathname + (params.toString() ? `?${params.toString()}` : '');
    sessionStorage.setItem('last_poles_url', fullUrl);
  }, [
    filters,
    sortKey,
    sortDir,
    currentPage,
    rowsPerPage,
    selectedPoleId,
    activeKpi,
    selectedSite,
    setSearchParams,
    searchParams,
    tagIds,
    tagMode,
    siteFilter.siteId,
    taggedOnly,
  ]);

  const handleSetFilters: React.Dispatch<React.SetStateAction<PoleFilterState>> = useCallback(
    (action) => {
      setFilters(action);
      setCurrentPage(1);
    },
    []
  );

  const handleSortChange = useCallback((key: PoleSortKey, dir?: PoleSortDir) => {
    setSortKey(key);
    setSortDir(dir || 'asc');
    setCurrentPage(1);
  }, []);

  const handleHeaderSort = useCallback(
    (key: PoleSortKey) => {
      if (sortKey === key) {
        setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
      } else {
        setSortKey(key);
        setSortDir(key === 'lastUpdatedAt' || key === 'registeredAt' ? 'desc' : 'asc');
      }
      setCurrentPage(1);
    },
    [sortKey]
  );

  const handleSelectKpi = useCallback((key: PoleKpiKey | null) => {
    setActiveKpi(key);
    setCurrentPage(1);
    if (!key) {
      setFilters((prev) => ({
        ...prev,
        statusTab: 'active',
        lifecycle: undefined,
        locationFilter: 'all',
        linkedDevice: 'all',
        withEvents30d: false,
      }));
      return;
    }
    if (key === 'active_poles') {
      setFilters((prev) => ({
        ...prev,
        statusTab: 'active',
        lifecycle: ['Active'],
        locationFilter: 'all',
        linkedDevice: 'all',
        withEvents30d: false,
      }));
    } else if (key === 'missing_location') {
      setFilters((prev) => ({
        ...prev,
        statusTab: 'active',
        lifecycle: undefined,
        locationFilter: 'missing_location',
        linkedDevice: 'all',
        withEvents30d: false,
      }));
    } else if (key === 'with_linked_device') {
      setFilters((prev) => ({
        ...prev,
        statusTab: 'active',
        lifecycle: undefined,
        locationFilter: 'all',
        linkedDevice: 'with',
        withEvents30d: false,
      }));
    } else if (key === 'with_events_30d') {
      setFilters((prev) => ({
        ...prev,
        statusTab: 'active',
        lifecycle: undefined,
        locationFilter: 'all',
        linkedDevice: 'all',
        withEvents30d: true,
      }));
    } else if (key === 'deleted') {
      setFilters((prev) => ({
        ...prev,
        statusTab: 'deleted',
        viewMode: 'table',
        lifecycle: undefined,
        locationFilter: 'all',
        linkedDevice: 'all',
        withEvents30d: false,
      }));
    }
  }, []);

  const handleClearKpi = useCallback(() => {
    setActiveKpi(null);
  }, []);

  const clearAllFilters = useCallback(() => {
    setActiveKpi(null);
    setTagIds([]);
    setTaggedOnly(false);
    setFilters((prev) => ({
      ...prev,
      search: undefined,
      lifecycle: undefined,
      site: selectedSite,
      locationFilter: 'all',
      protection: undefined,
      linkedDevice: 'all',
      withEvents30d: false,
      updatedRange: 'all',
      hideTestRecords: false,
    }));
    setCurrentPage(1);
  }, [selectedSite]);

  const kpis = useMemo(
    () => getPoleKpiCounts(poles, filters.site),
    [poles, filters.site]
  );

  const statusCounts = useMemo(
    () =>
      getPoleStatusTabCounts(poles, {
        site: filters.site,
        search: filters.search,
        hideTestRecords: filters.hideTestRecords,
      }),
    [poles, filters.site, filters.search, filters.hideTestRecords]
  );

  const availableProtections = useMemo(() => {
    const set = new Set<string>();
    poles.forEach((p) => {
      if (p.protection && p.protection.trim()) set.add(p.protection.trim());
    });
    return Array.from(set).sort();
  }, [poles]);

  const filteredPoles = useMemo(
    () =>
      filterPoles(poles, filters, getServerNow()).filter((pole) => {
        const links = assetLinksOf(tagState, pole.identifier);
        return (!taggedOnly || links.length > 0) && matchesTags(links, urlTags.valid, tagMode);
      }),
    [poles, filters, tagState, urlTags, tagMode, taggedOnly]
  );

  const sortedPoles = useMemo(
    () => sortPoles(filteredPoles, sortKey, sortDir),
    [filteredPoles, sortKey, sortDir]
  );

  const selectedMatches = useMemo(() => sortedPoles.filter(p=>selectedIds.has(p.identifier)).map(p=>p.identifier), [sortedPoles,selectedIds]);
  const activeTotalCount = useMemo(
    () => poles.filter((p) => p.lifecycle !== 'Deleted').length,
    [poles]
  );

  const siteScopedCount = useMemo(() => {
    return poles.filter((p) => {
      if (filters.statusTab === 'deleted' ? p.lifecycle !== 'Deleted' : p.lifecycle === 'Deleted') {
        return false;
      }
      if (filters.site && filters.site !== 'ALL' && p.siteName !== filters.site) return false;
      return true;
    }).length;
  }, [poles, filters.statusTab, filters.site]);

  const hasActiveFilters = Boolean(
    urlTags.valid.length || taggedOnly || filters.search ||
      filters.lifecycle?.length ||
      (filters.locationFilter && filters.locationFilter !== 'all') ||
      filters.protection?.length ||
      (filters.linkedDevice && filters.linkedDevice !== 'all') ||
      filters.withEvents30d ||
      (filters.updatedRange && filters.updatedRange !== 'all') ||
      filters.hideTestRecords
  );

  const handleToggleSelect = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleSelectAllPage = useCallback((all: boolean, pageIds: string[]) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (all) pageIds.forEach((id) => next.add(id));
      else pageIds.forEach((id) => next.delete(id));
      return next;
    });
  }, []);

  const handleSelectAllResults = useCallback(() => {
    setSelectedIds(new Set(sortedPoles.map((p) => p.identifier)));
    addToast('info', `Selected all ${sortedPoles.length} poles.`);
  }, [sortedPoles, addToast]);

  const handleExport = useCallback(() => {
    if (sortedPoles.length === 0) {
      addToast('info', 'No poles to export for current filter criteria.');
      return;
    }
    const dateStr = new Date().toISOString().split('T')[0];
    exportPolesToCsv(sortedPoles, `falcon_poles_${dateStr}.csv`);
    addToast('success', `Exported ${sortedPoles.length} poles to CSV.`);
  }, [sortedPoles, addToast]);

  const handleExportSelected = useCallback(() => {
    const selectedList = sortedPoles.filter((p) => selectedIds.has(p.identifier));
    if (selectedList.length === 0) return;
    const dateStr = new Date().toISOString().split('T')[0];
    exportPolesToCsv(selectedList, `falcon_poles_selected_${dateStr}.csv`);
    addToast('success', `Exported ${selectedList.length} selected poles to CSV.`);
  }, [sortedPoles, selectedIds, addToast]);

  const changeTags = (ids: string[]) => {
    setTagIds(ids);
    setCurrentPage(1);
    setSelectedIds(new Set());
  };

  const taggedNonPoles = useMemo(() => {
    if (!urlTags.valid.length) return 0;
    const poleIds = new Set(poles.map((pole) => pole.identifier));
    return taggedAssetIds(tagState, urlTags.valid, tagMode).filter((id) => !poleIds.has(id)).length;
  }, [poles, tagState, urlTags, tagMode]);

  // Action handlers
  const handleRegisterOpen = useCallback(() => {
    setIsRegisterOpen(true);
  }, []);

  const handleViewOnMap = useCallback((pole: PoleWithRelations) => {
    setSelectedPoleId(pole.identifier);
    setFilters((prev) => ({ ...prev, statusTab: 'active', viewMode: 'map' }));
  }, []);

  const handleRelocateOpen = useCallback((pole: PoleWithRelations) => {
    setRelocateTargetPole(pole);
  }, []);

  const handleEditOpen = useCallback((pole: PoleWithRelations) => {
    setEditTargetPole(pole);
  }, []);

  const handleDeleteOpen = useCallback((pole: PoleWithRelations) => {
    setDeleteTargetPole(pole);
  }, []);

  return (
    <div className="w-full max-w-[1600px] mx-auto pb-16">
      <div className="sr-only" role="status" aria-live="polite">
        {`Showing ${sortedPoles.length} ${filters.statusTab} ${sortedPoles.length === 1 ? 'pole' : 'poles'} in ${filters.viewMode} view.`}
      </div>
      <PolesPageHeader
        isRefreshing={isRefreshing}
        onRefresh={refreshAssets}
        onExport={handleExport}
        exportDisabled={sortedPoles.length === 0}
        onRegisterPole={handleRegisterOpen}
        permissions={permissions}
      />

      <AssetsModuleTabs
        activeTab="poles"
        polesCount={activeTotalCount}
        cableSpansCount={cableSpans.length}
      />

      <PolesKpiStrip
        kpis={kpis}
        activeKpi={activeKpi}
        onSelectKpi={handleSelectKpi}
        showEventsQuery={true}
        isLoading={isLoading}
      />

      <PolesToolbar
        tagFilter={
          tagsPreview && (
            <TagFilter
              selected={urlTags.valid}
              onChange={changeTags}
              match={tagMode}
              onMatchChange={(mode) => {
                setTagMode(mode);
                setCurrentPage(1);
                setSelectedIds(new Set());
              }}
            />
          )
        }
        onClearTagFilter={() => {
          setTagIds([]);
          setTaggedOnly(false);
        }}
        filters={filters}
        setFilters={handleSetFilters}
        sortKey={sortKey}
        sortDir={sortDir}
        onSortChange={handleSortChange}
        statusCounts={statusCounts}
        filteredCount={sortedPoles.length}
        sites={sites}
        availableProtections={availableProtections}
        hasTestFlag={hasTestFlag}
        activeKpi={activeKpi}
        onClearKpi={handleClearKpi}
        defaultSite={selectedSite}
      />



      <div className="mb-2 flex flex-col gap-2 empty:hidden">
        <UnknownSiteNotice show={siteFilter.missing} />
        <SiteScopeNote siteId={siteFilter.siteId} stat="assets" />
      </div>

      {tagsPreview && (
        <div className="mb-3 flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <TagFilterChips selected={urlTags.valid} onChange={changeTags} match={tagMode} />
            {taggedOnly && (
              <span className="inline-flex h-7 items-center gap-1 rounded-full border border-primary bg-primary/10 pl-2.5 pr-1.5 text-xs font-medium text-primary">
                Has any tag
                <button type="button" aria-label="Remove the has any tag filter" onClick={() => setTaggedOnly(false)} className="flex size-4 items-center justify-center rounded-full hover:bg-primary/15">
                  <X className="size-3" />
                </button>
              </span>
            )}
            <PreviewNotice className="ml-auto" />
          </div>
          <UnknownTagsNotice show={urlTags.ignored.length > 0} />
          {taggedNonPoles > 0 && !siteFilter.siteId && (
            <p role="status" className="text-xs text-muted-foreground">
              {taggedNonPoles} tagged {taggedNonPoles === 1 ? 'asset is not a pole and appears' : 'assets are not poles and appear'} in{' '}
              <Link to="/assets/maps" className="text-link hover:underline">
                Asset Maps
              </Link>
              .
            </p>
          )}
        </div>
      )}

      {filters.statusTab === 'deleted' ? (
        <PolesDeletedView
          poles={sortedPoles}
          capabilities={capabilities}
          permissions={permissions}
          hasActiveFilters={hasActiveFilters}
          onClearFilters={clearAllFilters}
          onRestore={async (pole) => {
            const res = await restorePole(pole.identifier);
            if (res.ok) {
              addToast('success', `Restored pole ${pole.identifier}.`);
            } else {
              addToast('error', res.error || 'Unable to restore pole.');
            }
          }}
        />
      ) : filters.statusTab === 'active' && filters.viewMode === 'map' ? (
        <PolesMapView
          poles={sortedPoles}
          cableSpans={cableSpans}
          sites={sites}
          activeSiteFilter={filters.site}
          selectedPoleId={selectedPoleId}
          onSelectPole={setSelectedPoleId}
          onRelocate={handleRelocateOpen}
          permissions={permissions}
        />
      ) : (
        <PolesTableView
          poles={sortedPoles}
          totalActiveDatasetCount={siteScopedCount}
          selectedIds={selectedIds}
          onToggleSelect={handleToggleSelect}
          onSelectAllPage={handleSelectAllPage}
          sortKey={sortKey}
          sortDir={sortDir}
          onSort={handleHeaderSort}
          currentPage={currentPage}
          setCurrentPage={setCurrentPage}
          rowsPerPage={rowsPerPage}
          setRowsPerPage={setRowsPerPage}
          hasActiveFilters={hasActiveFilters}
          noMatchTitle={urlTags.valid.length ? 'No assets match the selected tags.' : undefined}
          onClearFilters={clearAllFilters}
          onRegisterPole={handleRegisterOpen}
          onViewOnMap={handleViewOnMap}
          onRelocate={handleRelocateOpen}
          onEdit={handleEditOpen}
          onDelete={handleDeleteOpen}
          permissions={permissions}
          recentlyCreatedId={recentlyCreatedId}
          isLoading={isLoading}
          errorMessage={errorMessage}
          onRetry={retryLoad}
        />
      )}

      <PolesBulkActionBar
        selectedCount={selectedMatches.length}
        totalCount={sortedPoles.length}
        isAllResultsSelected={
          sortedPoles.length > 0 && selectedMatches.length === sortedPoles.length
        }
        onSelectAllResults={handleSelectAllResults}
        onExportSelected={handleExportSelected}
        tagActionsAvailable={tagsPreview}
        onAddTags={tagPermissions(getRoleFromAccountLabel(accountLabel)).canEditAsset ? () => setBulkTags({operation:'add',assets:selectedMatches}) : undefined}
        onRemoveTags={tagPermissions(getRoleFromAccountLabel(accountLabel)).canEditAsset ? () => setBulkTags({operation:'remove',assets:selectedMatches}) : undefined}
        onClear={() => setSelectedIds(new Set())}
        permissions={permissions}
      />

      <BulkTagsDialog open={bulkTags !== null} operation={bulkTags?.operation ?? 'add'} assets={bulkTags?.assets ?? []} onClose={() => setBulkTags(null)} />

      <RegisterPoleDialog
        open={isRegisterOpen}
        onOpenChange={(next) => {
          setIsRegisterOpen(next);
          if (!next) {
            setCurrentPage(1);
          }
        }}
        onOpenPole={(id) => navigate(`/assets/poles/${encodeURIComponent(id)}`)}
      />

      <RelocatePoleDialog
        pole={relocateTargetPole}
        open={Boolean(relocateTargetPole)}
        onOpenChange={(next) => {
          if (!next) setRelocateTargetPole(null);
        }}
      />

      <EditPoleDialog
        pole={editTargetPole}
        open={Boolean(editTargetPole)}
        onOpenChange={(next) => {
          if (!next) setEditTargetPole(null);
        }}
      />

      <DeletePoleDialog
        pole={deleteTargetPole}
        open={Boolean(deleteTargetPole)}
        onOpenChange={(next) => {
          if (!next) setDeleteTargetPole(null);
        }}
        onViewLinkedDevices={() => {
          if (deleteTargetPole) {
            navigate(`/assets/poles/${encodeURIComponent(deleteTargetPole.identifier)}?tab=devices`);
          }
        }}
        onViewCableSpans={() => {
          if (deleteTargetPole) {
            navigate(`/assets/poles/${encodeURIComponent(deleteTargetPole.identifier)}?tab=spans`);
          }
        }}
        onDeleted={() => {
          setFilters((prev) => ({ ...prev, statusTab: 'deleted', viewMode: 'table' }));
        }}
      />
    </div>
  );
}
