import { useState, useMemo, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { InboxHeader } from '@/components/events/InboxHeader';
import { SummaryStrip, type QuickFilterKey } from '@/components/events/SummaryStrip';
import { EMPTY_INBOX_FILTERS, InboxToolbar, type InboxFilters } from '@/components/events/InboxToolbar';
import { EventGalleryView } from '@/components/events/EventGalleryView';
import { defaultColumnVisibility, EventTableView } from '@/components/events/EventTableView';
import { BulkActionBar } from '@/components/events/BulkActionBar';
import { useAppContext } from '@/contexts/AppContext';
import { getRoleFromAccountLabel } from '@/lib/permissions';
import { canAcknowledge } from '@/features/eventRisk/rules';
import { canThreat, hasWorkflow, threatPath } from '@/features/threats/rules';
import type { ThreatId } from '@/features/threats/types';
import { CreateCaseDialog } from '@/components/events/dialogs/CreateCaseDialog';
import { DismissEventDialog } from '@/components/events/dialogs/DismissEventDialog';
import { AssignEventDialog } from '@/components/events/dialogs/AssignEventDialog';
import { KeyboardShortcutsDialog } from '@/components/events/dialogs/KeyboardShortcutsDialog';
import { LightboxModal } from '@/components/events/dialogs/LightboxModal';
import { useEvents } from '@/contexts/EventsContext';
import { useAssets } from '@/contexts/AssetsContext';
import { useToast } from '@/contexts/ToastContext';
import { SearchX, History, ArrowLeft, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatId } from '@/lib/utils';
import type { FalconEvent } from '@/data/events';
import { filterEvents, sortEvents, exportEventsToCsv, parseInboxUrlState, type EventFilterState } from '@/data/eventSelectors';
import { getEventsForPole } from '@/data/poleSelectors';
import { TAG_CFG } from '@/features/tags/config';
import { ANY_TAG_PARAM, eventIdsWithTags, eventLinksOf, parseTagParam, resolveUrlTagIds, taggedEventIds } from '@/features/tags/rules';
import { tagsPreview, useTagState } from '@/features/tags/store';
import { UnknownTagsNotice } from '@/features/tags/TagFilter';
import { useSites } from '@/features/sites/hooks';
import { resolveSiteParam } from '@/features/sites/rules';
import { UnknownSiteNotice } from '@/features/sites/SiteNotices';

/** Event inbox page: every event of the threats the role may see (consolidated view). */
export default function Events() {
  return <EventInbox />;
}

export interface EventInboxProps {
  /** Scope to one threat (threat page Events tab, TFV 357 FR 9). Filters stay in the URL. */
  threatId?: ThreatId;
}

/** Threat pages have no cases (Dec 2026 structure), so their inbox drops the Case column. */
const THREAT_COLUMNS = { ...defaultColumnVisibility, case: false };

/**
 * The Event inbox. Without `threatId` it is the consolidated inbox; with it, the same screen
 * filtered to one threat by the threat kept on each event record.
 */
export function EventInbox({ threatId }: EventInboxProps) {
  const { accountLabel } = useAppContext();
  const role = getRoleFromAccountLabel(accountLabel);
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { events: allEvents, activeEventId, bulkAcknowledge } = useEvents();
  // Only events of threats the role may see; one threat on a threat page.
  const events = useMemo(
    () => allEvents.filter((event) => (threatId ? event.threatId === threatId : !event.threatId || canThreat(role, event.threatId, 'events.view'))),
    [allEvents, threatId, role],
  );
  const { getPoleById } = useAssets();
  const { addToast } = useToast();
  const scopedPoleId = searchParams.get('pole') || undefined;

  // 1. Filter state, kept in the URL (E1). A stale ?priority= is ignored.
  const readFilters = (params: URLSearchParams): InboxFilters => {
    const url = parseInboxUrlState(params);
    return {
      search: url.q,
      risk: url.risk,
      caseFilter: url.case,
      ack: url.ack,
      timeRange: url.time,
      origin: url.origin,
      device: params.get('device') || undefined,
      asset: params.get('asset') || undefined,
      capturedBefore: params.get('captured_before') || undefined,
      fromEventId: params.get('from') || undefined,
      tags: params.get('tags') || undefined,
      siteId: params.get('siteId') || undefined,
    };
  };
  const [filters, setFilters] = useState<InboxFilters>(() => readFilters(searchParams));

  // View mode: table or gallery (?view=gallery)
  const [viewMode, setViewMode] = useState<'table' | 'gallery'>(() => (!threatId && searchParams.get('view') === 'gallery' ? 'gallery' : 'table'));

  // 2. Sorting: captured time, newest first, by default.
  const [sortConfig, setSortConfig] = useState<{ key: string; direction: 'asc' | 'desc' }>(() => {
    const rawSort = searchParams.get('sort');
    if (rawSort && rawSort.includes(':')) {
      const [key, dir] = rawSort.split(':');
      if (key !== 'priority') return { key, direction: dir === 'asc' ? 'asc' : 'desc' };
    }
    return { key: 'captured', direction: 'desc' };
  });

  const handleSort = (key: string) => {
    setSortConfig((prev) => (prev.key === key ? { key, direction: prev.direction === 'asc' ? 'desc' : 'asc' } : { key, direction: 'desc' }));
  };

  // 3. Pagination
  const [currentPage, setCurrentPage] = useState<number>(() => {
    const p = parseInt(searchParams.get('page') || '1', 10);
    return isNaN(p) || p < 1 ? 1 : p;
  });
  const defaultRows = threatId ? 25 : 50;
  const [rowsPerPage, setRowsPerPage] = useState<number>(() => {
    const l = parseInt(searchParams.get('limit') ?? '', 10);
    return isNaN(l) || l < 1 ? defaultRows : l;
  });

  useEffect(() => {
    setCurrentPage(1);
  }, [filters]);

  // Keep the URL in sync with the filters.
  useEffect(() => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      const put = (key: string, value: string | undefined) => (value ? next.set(key, value) : next.delete(key));
      put('q', filters.search || undefined);
      put('risk', filters.risk);
      put('case', filters.caseFilter);
      put('ack', filters.ack);
      put('time', filters.timeRange);
      put('source', filters.origin);
      put('device', filters.device);
      put('asset', filters.asset);
      put('captured_before', filters.capturedBefore);
      put('from', filters.fromEventId);
      put('tags', filters.tags);
      put('siteId', filters.siteId);
      ['priority', 'tab', 'status', 'type', 'filter'].forEach((key) => next.delete(key));
      put('view', viewMode === 'gallery' ? 'gallery' : undefined);
      put('sort', sortConfig.key !== 'captured' || sortConfig.direction !== 'desc' ? `${sortConfig.key}:${sortConfig.direction}` : undefined);
      put('page', currentPage > 1 ? String(currentPage) : undefined);
      put('limit', rowsPerPage !== defaultRows ? String(rowsPerPage) : undefined);
      return next;
    }, { replace: true });
  }, [filters, viewMode, sortConfig, currentPage, rowsPerPage, defaultRows, setSearchParams]);

  // Back and forward, or links from other pages, update the filters.
  useEffect(() => {
    const next = readFilters(searchParams);
    setFilters((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  useEffect(() => {
    if (!threatId) document.title = 'Event inbox - FALCON';
  }, [threatId]);

  // Persist current inbox URL to sessionStorage so detail view back returns to exact state
  useEffect(() => {
    const fullUrl = window.location.pathname + window.location.search;
    sessionStorage.setItem('last_inbox_url', fullUrl);
  }, [searchParams]);

  // 4. KPI cards: Total clears every filter, the others set one filter (E1).
  const activeQuickFilter: QuickFilterKey | null =
    filters.risk === 'high' && !filters.caseFilter && !filters.timeRange
      ? 'high_risk'
      : filters.caseFilter === 'with' && !filters.risk && !filters.timeRange
        ? 'with_case'
        : filters.timeRange === '24h' && !filters.risk && !filters.caseFilter
          ? 'last_24h'
          : null;

  const handleSelectQuickFilter = (key: QuickFilterKey | null) => {
    const base = { risk: undefined, caseFilter: undefined, timeRange: undefined } as const;
    if (key === 'total') setFilters((f) => ({ ...EMPTY_INBOX_FILTERS, device: f.device, asset: f.asset, capturedBefore: f.capturedBefore, fromEventId: f.fromEventId }));
    else if (key === 'high_risk') setFilters((f) => ({ ...f, ...base, risk: 'high' }));
    else if (key === 'with_case') setFilters((f) => ({ ...f, ...base, caseFilter: 'with' }));
    else if (key === 'last_24h') setFilters((f) => ({ ...f, ...base, timeRange: '24h' }));
    else setFilters((f) => ({ ...f, ...base }));
  };

  // 6. Filter & Sorting via eventSelectors Single Source of Truth
  const poleScopeEventIds = useMemo(() => {
    if (!scopedPoleId) return undefined;
    const poleObj = getPoleById(scopedPoleId);
    if (!poleObj) return [] as string[];
    return getEventsForPole(
      poleObj,
      poleObj.connectedSpans,
      poleObj.linkedDevices,
      events
    ).allEvents.map((ev) => ev.id);
  }, [scopedPoleId, getPoleById, events]);

  // Tag filter (Run 3). Unknown and deleted ids are ignored, merged ids follow the survivor.
  const tagDoc = useTagState();
  const urlTags = useMemo(() => resolveUrlTagIds(tagDoc, tagsPreview ? parseTagParam(filters.tags) : []), [tagDoc, filters.tags]);
  // tags=any (from the Sites "Tagged events" link) lists events with at least one tag.
  const anyTag = tagsPreview && filters.tags === ANY_TAG_PARAM;
  const scanCapped = (anyTag || urlTags.valid.length > 0) && events.length > TAG_CFG.eventInboxTagScanCap;
  const tagEventIds = useMemo(() => {
    if (!anyTag && !urlTags.valid.length) return undefined;
    const tagged = anyTag ? eventIdsWithTags(tagDoc) : new Set(taggedEventIds(tagDoc, urlTags.valid));
    // Events are newest first, so the cap keeps the latest ones.
    return events.slice(0, TAG_CFG.eventInboxTagScanCap).flatMap((event) => (tagged.has(event.id) ? [event.id] : []));
  }, [tagDoc, urlTags, events, anyTag]);

  // Site filter (S2). An unknown or deleted site id falls back to every site, with a notice.
  const { sites } = useSites();
  const siteParam = resolveSiteParam(sites, filters.siteId);

  const filterState: EventFilterState = useMemo(() => {
    return {
      tagEventIds,
      siteId: siteParam.site?.id,
      search: filters.search,
      risk: filters.risk,
      ack: filters.ack,
      caseFilter: filters.caseFilter,
      timeRange: filters.timeRange,
      origin: filters.origin,
      device: filters.device,
      asset: filters.asset,
      poleScopeEventIds,
      capturedBefore: filters.capturedBefore || searchParams.get('captured_before') || undefined,
      fromEventId: filters.fromEventId || searchParams.get('from') || undefined,
    };
  }, [filters, poleScopeEventIds, searchParams, tagEventIds, siteParam.site?.id]);

  // Alert History or Pole Scoped Context Evaluation
  const isContextScoped = Boolean(
    scopedPoleId ||
      ((filters.asset || filters.device) && (filterState.capturedBefore || filterState.fromEventId))
  );
  const contextScopeLabel = scopedPoleId || formatId(filters.asset || filters.device || 'CBL-005');
  const contextFromEventId = filterState.fromEventId || filterState.capturedBefore || null;

  const scopedEventsForKpis = useMemo(() => {
    if (isContextScoped) {
      return filterEvents(events, {
        asset: filters.asset,
        device: filters.device,
        poleScopeEventIds,
        capturedBefore: filterState.capturedBefore,
      });
    }
    return events;
  }, [events, isContextScoped, filters.asset, filters.device, poleScopeEventIds, filterState.capturedBefore]);

  const handleClearContextFilter = () => {
    if (scopedPoleId) {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.delete('pole');
        return next;
      });
    }
    setFilters((prev) => {
      const next = { ...prev };
      delete next.asset;
      delete next.device;
      delete next.capturedBefore;
      delete next.fromEventId;
      return next;
    });
  };

  const filteredEvents = useMemo(() => {
    const matched = filterEvents(events, filterState);
    return sortEvents(matched, sortConfig.key, sortConfig.direction, (id) => eventLinksOf(tagDoc, id).length);
  }, [events, filterState, sortConfig, tagDoc]);

  // 7. Multi-Row Selection
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const handleToggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSelectAllPage = (selectAll: boolean, pageIds: string[]) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (selectAll) {
        pageIds.forEach((id) => next.add(id));
      } else {
        pageIds.forEach((id) => next.delete(id));
      }
      return next;
    });
  };

  const handleClearSelection = () => {
    setSelectedIds(new Set());
  };

  const handleSelectAllResults = () => {
    setSelectedIds(new Set(filteredEvents.map((e) => e.id)));
  };

  // 8. Bulk Operations
  const handleBulkAcknowledge = () => {
    if (selectedIds.size === 0) return;
    const ids = Array.from(selectedIds);
    bulkAcknowledge(ids);
    setSelectedIds(new Set());
  };

  const handleBulkExport = () => {
    if (selectedIds.size === 0) return;
    const selectedList = events.filter((e) => selectedIds.has(e.id));
    exportEventsToCsv(selectedList);
    addToast('success', `Exported ${selectedList.length} selected events.`);
  };

  // 9. Dialog States
  const [createCaseEventId, setCreateCaseEventId] = useState<string | null>(null);
  const [dismissEventId, setDismissEventId] = useState<string | null>(null);
  const [assignEventId, setAssignEventId] = useState<string | null>(null);
  const [bulkDismissOpen, setBulkDismissOpen] = useState(false);
  const [bulkAssignOpen, setBulkAssignOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [lightboxEvent, setLightboxEvent] = useState<FalconEvent | null>(null);

  // Event to workflow (threat pages): the workflow page opens Start workflow with this event chosen.
  const startWorkflow =
    threatId && hasWorkflow(threatId) && canThreat(role, threatId, 'preventive.manage')
      ? (id: string) => navigate(`${threatPath(threatId, 'preventive', 'workflow')}?event=${encodeURIComponent(id)}`)
      : undefined;

  const targetCreateCaseEvent = useMemo(
    () => events.find((e) => e.id === createCaseEventId) || null,
    [events, createCaseEventId]
  );
  const targetDismissEvent = useMemo(
    () => events.find((e) => e.id === dismissEventId) || null,
    [events, dismissEventId]
  );
  const targetAssignEvent = useMemo(
    () => events.find((e) => e.id === assignEventId) || null,
    [events, assignEventId]
  );

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[1920px] flex-col bg-background pb-8 text-foreground antialiased">
      {/* One wrapper: header, KPI group, controls and table share the same left and right edge. */}
      {!threatId && <InboxHeader filteredEvents={filteredEvents} />}

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Context Banner (Section 6: Alert History Scoped View) */}
        {isContextScoped && (
          <div
            data-testid="context-banner"
            className="mt-6 min-h-[44px] px-4 py-2.5 rounded-xl border border-border bg-card shadow-xs flex flex-wrap items-center justify-between gap-3 text-xs"
          >
            <div className="flex items-center gap-2.5">
              <div className="size-6 rounded-md bg-primary/10 text-primary flex items-center justify-center shrink-0">
                <History className="size-3.5" />
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {scopedPoleId ? (
                  <>
                    <span className="font-semibold text-foreground">
                      Events for pole <span className="font-mono">{scopedPoleId}</span>:{' '}
                      {filteredEvents.length} events
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      (Includes events directly on this pole, mounted devices, and connected cable spans)
                    </span>
                  </>
                ) : (
                  <>
                    <span className="font-semibold text-foreground">
                      Alert history for {contextScopeLabel}: {filteredEvents.length} events captured before {formatId(contextFromEventId || 'EVT-0258')}
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      (Counts are scoped to this {filters.device ? 'device' : 'span'})
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              {scopedPoleId && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => navigate(`/assets/poles/${encodeURIComponent(scopedPoleId)}`)}
                  className="h-7 px-2.5 text-xs border-border hover:bg-muted text-foreground gap-1.5 cursor-pointer font-medium"
                >
                  <ArrowLeft className="size-3" />
                  <span>Back to {scopedPoleId}</span>
                </Button>
              )}
              {contextFromEventId && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => navigate(`/events/${contextFromEventId}`)}
                  className="h-7 px-2.5 text-xs border-border hover:bg-muted text-foreground gap-1.5 cursor-pointer font-medium"
                >
                  <ArrowLeft className="size-3" />
                  <span>Back to {formatId(contextFromEventId)}</span>
                </Button>
              )}

              <Button
                variant="ghost"
                size="sm"
                onClick={handleClearContextFilter}
                className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
              >
                Clear filter
              </Button>
            </div>
          </div>
        )}

        {/* KPI group: 32px below the header */}
        {/* On a threat page the threat header already shows the counts. */}
        <div className={threatId ? 'hidden' : 'mt-8'}>
          <SummaryStrip
            eventsOverride={isContextScoped ? scopedEventsForKpis : events}
            activeQuickFilter={activeQuickFilter}
            onSelectQuickFilter={handleSelectQuickFilter}
          />
        </div>

        {/* Controls: two rows, 24px below the KPI group */}
        <div className={threatId ? 'mt-0' : 'mt-6'}>
        <InboxToolbar
          filters={filters}
          setFilters={setFilters}
          viewMode={viewMode}
          setViewMode={setViewMode}
          filteredCount={filteredEvents.length}
          tagFilterIds={urlTags.valid}
          siteId={siteParam.site?.id}
          scoped={Boolean(threatId)}
        />
        </div>

        {(siteParam.missing || (tagsPreview && (urlTags.ignored.length > 0 || anyTag || scanCapped))) && (
          <div className="mb-2 flex flex-col gap-2">
            <UnknownSiteNotice show={siteParam.missing} />
            {tagsPreview && (
              <>
              <UnknownTagsNotice show={urlTags.ignored.length > 0} />
              {anyTag && (
                <span className="inline-flex h-7 w-fit items-center gap-1 rounded-full border border-primary bg-primary/10 pl-2.5 pr-1.5 text-xs font-medium text-primary">
                  Has any tag
                  <button type="button" aria-label="Remove has any tag filter" onClick={() => setFilters((f) => ({ ...f, tags: undefined }))} className="flex size-4 items-center justify-center rounded-full hover:bg-primary/15">
                    <X className="size-3" />
                  </button>
                </span>
              )}
              {scanCapped && (
                <p role="status" className="text-xs text-muted-foreground">
                  Showing tag matches from the latest {TAG_CFG.eventInboxTagScanCap} events.
                </p>
              )}
              </>
            )}
          </div>
        )}

        {/* Content Area (Table or Gallery) */}
        <div className="flex-1 flex flex-col min-h-[500px]">
          {filteredEvents.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 px-4 rounded-xl border border-dashed border-border bg-card text-center gap-3">
              <div className="size-12 rounded-full bg-muted flex items-center justify-center text-muted-foreground">
                <SearchX className="size-6" />
              </div>
              <div className="flex flex-col gap-1">
                <h3 className="font-semibold text-sm text-foreground">
                  {urlTags.valid.length || anyTag ? 'No events have the selected tags.' : 'No events match these filters.'}
                </h3>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setFilters(EMPTY_INBOX_FILTERS)}
                className="h-8 px-3 text-xs mt-2"
              >
                Clear filters
              </Button>
            </div>
          ) : viewMode === 'table' ? (
            <div>
              <EventTableView
                showThreat={!threatId}
                columns={threatId ? THREAT_COLUMNS : undefined}
                events={filteredEvents}
                selectedIds={selectedIds}
                onToggleSelect={handleToggleSelect}
                onSelectAllPage={handleSelectAllPage}
                activeEventId={activeEventId}
                onRowClick={(evt) => navigate(`/events/${evt.uuid ?? evt.id}`)}
                sortConfig={sortConfig}
                onSort={handleSort}
                currentPage={currentPage}
                setCurrentPage={setCurrentPage}
                rowsPerPage={rowsPerPage}
                setRowsPerPage={setRowsPerPage}
                onOpenAssignDialog={(id) => setAssignEventId(id)}
                onOpenDismissDialog={(id) => setDismissEventId(id)}
                onOpenCreateCaseDialog={(id) => setCreateCaseEventId(id)}
                hideCreateCase={Boolean(threatId)}
                onStartWorkflow={startWorkflow}
                onOpenLightbox={(evt) => setLightboxEvent(evt)}
              />
            </div>
          ) : (
            <EventGalleryView
              events={filteredEvents}
              selectedIds={selectedIds}
              onToggleSelect={handleToggleSelect}
              activeEventId={activeEventId}
              onCardClick={(evt) => navigate(`/events/${evt.uuid ?? evt.id}`)}
              onOpenAssignDialog={(id) => setAssignEventId(id)}
              onOpenDismissDialog={(id) => setDismissEventId(id)}
              onOpenCreateCaseDialog={(id) => setCreateCaseEventId(id)}
              hideCreateCase={Boolean(threatId)}
              onStartWorkflow={startWorkflow}
            />
          )}
        </div>
      </div>

      {/* Floating Bulk Action Bar */}
      <BulkActionBar
        selectedCount={selectedIds.size}
        totalCount={filteredEvents.length}
        isAllResultsSelected={selectedIds.size === filteredEvents.length && filteredEvents.length > 0}
        onSelectAllResults={handleSelectAllResults}
        onAcknowledge={canAcknowledge(getRoleFromAccountLabel(accountLabel)) ? handleBulkAcknowledge : undefined}
        onAssign={() => setBulkAssignOpen(true)}
        onCreateCase={
          threatId
            ? undefined
            : () => {
                if (selectedIds.size > 0) {
                  const firstId = Array.from(selectedIds)[0];
                  setCreateCaseEventId(firstId);
                }
              }
        }
        onDismiss={() => setBulkDismissOpen(true)}
        onExport={handleBulkExport}
        onClear={handleClearSelection}
      />

      {/* Action Dialogs */}
      <CreateCaseDialog
        open={!!createCaseEventId}
        onOpenChange={(open) => !open && setCreateCaseEventId(null)}
        event={targetCreateCaseEvent}
      />

      <DismissEventDialog
        open={!!dismissEventId || bulkDismissOpen}
        onOpenChange={(open) => {
          if (!open) {
            setDismissEventId(null);
            setBulkDismissOpen(false);
          }
        }}
        event={targetDismissEvent}
        bulkIds={bulkDismissOpen ? Array.from(selectedIds) : undefined}
      />

      <AssignEventDialog
        open={!!assignEventId || bulkAssignOpen}
        onOpenChange={(open) => {
          if (!open) {
            setAssignEventId(null);
            setBulkAssignOpen(false);
          }
        }}
        event={targetAssignEvent}
        bulkIds={bulkAssignOpen ? Array.from(selectedIds) : undefined}
      />

      <KeyboardShortcutsDialog
        open={shortcutsOpen}
        onOpenChange={setShortcutsOpen}
      />

      <LightboxModal
        open={!!lightboxEvent}
        onOpenChange={(open) => !open && setLightboxEvent(null)}
        event={lightboxEvent}
      />
    </div>
  );
}
