import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  Search,
  X,
  ChevronDown,
  ChevronRight,
  PanelLeftClose,
  MapPinOff,
  Cpu,
  Cable,
  SearchX,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip';
import {
  ASSET_MAP_SEARCH_DEBOUNCE_MS,
  CABLE_TYPE_META,
  POINT_ASSET_META,
} from '@/components/map/mapConfig';
import { renderPointAssetGlyph } from './AssetMapLayersPopover';
import type {
  AssetMapFeature,
  CableMapFeature,
  DeviceMapFeature,
  PointAssetMapFeature,
} from '@/data/assetMapData';
import {
  computePinnedStickyHeaderIndex,
  type AssetMapLayerState,
  type FeatureCountsSummary,
  type FeatureGroupKey,
} from '@/data/assetMapSelectors';
import { formatConnectivityStateLabel } from '@/data/deviceSelectors';

export interface AssetMapFeaturesPanelProps {
  visibleInventory: AssetMapFeature[];
  groups: {
    RT: PointAssetMapFeature[];
    FDC: PointAssetMapFeature[];
    FDP: PointAssetMapFeature[];
    ROL: PointAssetMapFeature[];
    CABLES: CableMapFeature[];
    DEVICES: DeviceMapFeature[];
  };
  counts: FeatureCountsSummary;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  withoutLocationOnly: boolean;
  onToggleWithoutLocation: () => void;
  activeSiteScope: string;
  onOpenLayersForHidden?: (layerKey?: keyof AssetMapLayerState | null) => void;
  selectedFeatureId: string | null;
  hoveredFeatureId: string | null;
  onSelectFeature: (feature: AssetMapFeature) => void;
  onClearSelection: () => void;
  onHoverFeature: (featureId: string | null) => void;
  onCollapse?: () => void;
  isPreviewDataMode?: boolean;
  isLoading?: boolean;
  showHeader?: boolean;
}

type VirtualRow =
  | {
      rowKind: 'header';
      groupKey: FeatureGroupKey;
      label: string;
      count: number;
    }
  | {
      rowKind: 'item';
      feature: AssetMapFeature;
    };

const STORAGE_COLLAPSED_KEY = 'falcon_asset_maps_collapsed_groups';

function highlightMatch(text: string, query: string): React.ReactNode {
  const q = query.trim();
  if (!q) return text;
  const idx = text.toLowerCase().indexOf(q.toLowerCase());
  if (idx === -1) return text;
  return (
    <>
      {text.slice(0, idx)}
      <mark className="bg-primary/25 text-foreground rounded px-0.5">
        {text.slice(idx, idx + q.length)}
      </mark>
      {text.slice(idx + q.length)}
    </>
  );
}

export const AssetMapFeaturesPanel: React.FC<AssetMapFeaturesPanelProps> = ({
  visibleInventory,
  groups,
  counts,
  searchQuery,
  onSearchChange,
  withoutLocationOnly,
  onToggleWithoutLocation,
  activeSiteScope,
  onOpenLayersForHidden,
  selectedFeatureId,
  hoveredFeatureId,
  onSelectFeature,
  onClearSelection,
  onHoverFeature,
  onCollapse,
  isPreviewDataMode = false,
  isLoading = false,
  showHeader = true,
}) => {
  const [rawInput, setRawInput] = useState(searchQuery);
  const [focusedIndex, setFocusedIndex] = useState<number>(-1);
  const [scrollTop, setScrollTop] = useState<number>(0);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Sync external URL query changes into input
  useEffect(() => {
    setRawInput(searchQuery);
  }, [searchQuery]);

  // 200 ms debounced search (Section 9.2)
  useEffect(() => {
    const timer = setTimeout(() => {
      if (rawInput !== searchQuery) {
        onSearchChange(rawInput);
      }
    }, ASSET_MAP_SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [rawInput, searchQuery, onSearchChange]);

  // Persisted collapsed state per group (Section 9.4)
  const [collapsedGroups, setCollapsedGroups] = useState<Record<FeatureGroupKey, boolean>>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_COLLAPSED_KEY);
      if (saved) return JSON.parse(saved);
    } catch {
      // fallback defaults
    }
    return {
      RT: false,
      FDC: true,
      FDP: true,
      ROL: false,
      CABLES: true,
      DEVICES: false,
    };
  });

  const toggleGroup = useCallback((key: FeatureGroupKey) => {
    setCollapsedGroups((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      try {
        localStorage.setItem(STORAGE_COLLAPSED_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota
      }
      return next;
    });
  }, []);

  const isSearching = searchQuery.trim().length > 0;

  // Build flat virtualized list: flat results during search, grouped collapsible rows otherwise
  const virtualRows = useMemo<VirtualRow[]>(() => {
    if (isSearching) {
      return visibleInventory.map((feature) => ({ rowKind: 'item' as const, feature }));
    }

    const orderedGroups: Array<{
      key: FeatureGroupKey;
      label: string;
      items: AssetMapFeature[];
    }> = [
      { key: 'RT', label: 'RT', items: groups.RT },
      { key: 'FDC', label: 'FDC', items: groups.FDC },
      { key: 'FDP', label: 'FDP', items: groups.FDP },
      { key: 'ROL', label: 'ROL', items: groups.ROL },
      { key: 'CABLES', label: 'Cables', items: groups.CABLES },
      { key: 'DEVICES', label: 'Devices', items: groups.DEVICES },
    ];

    const rows: VirtualRow[] = [];
    for (const grp of orderedGroups) {
      if (grp.items.length === 0) continue;
      rows.push({
        rowKind: 'header',
        groupKey: grp.key,
        label: grp.label,
        count: grp.items.length,
      });
      if (!collapsedGroups[grp.key]) {
        for (const item of grp.items) {
          rows.push({ rowKind: 'item', feature: item });
        }
      }
    }
    return rows;
  }, [isSearching, visibleInventory, groups, collapsedGroups]);

  const HEADER_HEIGHT = 40;
  const ITEM_HEIGHT = 44;

  // Precompute deterministic start offsets for every sticky header so scrollTop comparison is exact (W4)
  const { stickyHeaderIndices, headerStartOffsets } = useMemo(() => {
    const indices: number[] = [];
    const offsets = new Map<number, number>();
    let y = 0;
    virtualRows.forEach((row, idx) => {
      if (row.rowKind === 'header') {
        indices.push(idx);
        offsets.set(idx, y);
        y += HEADER_HEIGHT;
      } else {
        y += ITEM_HEIGHT;
      }
    });
    return { stickyHeaderIndices: indices, headerStartOffsets: offsets };
  }, [virtualRows]);

  const rowVirtualizer = useVirtualizer({
    count: virtualRows.length,
    getScrollElement: () => scrollContainerRef.current,
    estimateSize: (index) => (virtualRows[index]?.rowKind === 'header' ? HEADER_HEIGHT : ITEM_HEIGHT),
    overscan: 10,
  });

  // Track which group header has ACTUALLY scrolled off the top edge (strictly eliminates W4 duplicate header)
  const virtualItems = rowVirtualizer.getVirtualItems();
  const activeStickyHeaderRow = useMemo(() => {
    if (isSearching) return null;
    const pinnedIdx = computePinnedStickyHeaderIndex(scrollTop, stickyHeaderIndices, headerStartOffsets);
    if (pinnedIdx === null) return null;
    const row = virtualRows[pinnedIdx];
    return row?.rowKind === 'header' ? row : null;
  }, [isSearching, scrollTop, stickyHeaderIndices, headerStartOffsets, virtualRows]);

  // Auto-scroll selected feature row into view
  useEffect(() => {
    if (!selectedFeatureId) return;
    const idx = virtualRows.findIndex(
      (r) => r.rowKind === 'item' && r.feature.id === selectedFeatureId
    );
    if (idx !== -1) {
      rowVirtualizer.scrollToIndex(idx, { align: 'auto' });
    }
  }, [selectedFeatureId, virtualRows, rowVirtualizer]);

  // Keyboard navigation across virtualized rows (ArrowUp, ArrowDown, Enter, Escape)
  const handleListKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClearSelection();
      setFocusedIndex(-1);
      return;
    }
    if (virtualRows.length === 0) return;

    const itemIndices = virtualRows
      .map((r, i) => (r.rowKind === 'item' ? i : -1))
      .filter((i) => i !== -1);
    if (itemIndices.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const pos = itemIndices.indexOf(focusedIndex);
      const nextIdx = pos === -1 ? itemIndices[0] : itemIndices[Math.min(pos + 1, itemIndices.length - 1)];
      setFocusedIndex(nextIdx);
      rowVirtualizer.scrollToIndex(nextIdx, { align: 'auto' });
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const pos = itemIndices.indexOf(focusedIndex);
      const prevIdx = pos <= 0 ? itemIndices[0] : itemIndices[pos - 1];
      setFocusedIndex(prevIdx);
      rowVirtualizer.scrollToIndex(prevIdx, { align: 'auto' });
    } else if (e.key === 'Enter' && focusedIndex >= 0) {
      const target = virtualRows[focusedIndex];
      if (target?.rowKind === 'item') {
        e.preventDefault();
        onSelectFeature(target.feature);
      }
    }
  };

  const renderGroupIcon = (key: FeatureGroupKey) => {
    if (key === 'RT' || key === 'FDC' || key === 'FDP' || key === 'ROL') {
      const meta = POINT_ASSET_META[key];
      return (
        <span className={`size-5 rounded-full flex items-center justify-center shrink-0 ${meta.dotClass}`}>
          {renderPointAssetGlyph(key, 'size-3')}
        </span>
      );
    }
    if (key === 'CABLES') {
      return (
        <span className="size-5 rounded-full bg-muted border border-border text-muted-foreground flex items-center justify-center shrink-0">
          <Cable className="size-3" />
        </span>
      );
    }
    return (
      <span className="size-5 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
        <Cpu className="size-3" />
      </span>
    );
  };

  const renderRowLeadingIcon = (feature: AssetMapFeature) => {
    if (feature.kind === 'asset') {
      const meta = POINT_ASSET_META[feature.assetType];
      return (
        <span className={`size-6 rounded-full flex items-center justify-center shrink-0 ${meta.dotClass}`}>
          {renderPointAssetGlyph(feature.assetType, 'size-3')}
        </span>
      );
    }
    if (feature.kind === 'cable') {
      const meta = CABLE_TYPE_META[feature.cableType];
      return (
        <span className="size-6 rounded-full bg-muted border border-border flex items-center justify-center shrink-0">
          <span className={`w-3.5 h-0.5 rounded-full ${meta.swatchClass}`} />
        </span>
      );
    }
    if (feature.kind === 'device') {
      const dotColor =
        feature.connectivityState === 'online'
          ? 'bg-emerald-600 text-white'
          : feature.connectivityState === 'offline'
          ? 'bg-destructive text-destructive-foreground'
          : 'bg-slate-500 text-white';
      return (
        <span className={`size-6 rounded-full flex items-center justify-center font-sans text-xs font-bold shrink-0 ${dotColor}`}>
          D
        </span>
      );
    }
    return null;
  };

  const getSecondaryLine = (feature: AssetMapFeature): string | null => {
    if (feature.kind === 'asset') {
      if (feature.assetType === 'ROL' && feature.parentCableCode) {
        return `On cable ${feature.parentCableType || 'FDCBL'} ${feature.parentCableCode}`;
      }
      if (feature.name && feature.name !== feature.code) {
        return feature.name;
      }
      if (isSearching) return `${feature.assetType} · ${feature.site}`;
      return null;
    }
    if (feature.kind === 'cable') {
      if (feature.name && feature.name !== feature.code) return feature.name;
      return feature.category;
    }
    if (feature.kind === 'device') {
      const parts: string[] = [];
      if (feature.alias) parts.push(feature.alias);
      parts.push(
        feature.isInstalled
          ? formatConnectivityStateLabel(feature.connectivityState)
          : 'Not installed'
      );
      return parts.join(' · ');
    }
    return null;
  };

  return (
    <div
      className="flex flex-col w-full h-full max-h-full min-h-0 bg-popover text-foreground select-none overflow-hidden"
      data-testid="asset-map-features-panel"
    >
      {/* 1. Fixed Header with quiet Scope line matching shell selector (W8) */}
      {showHeader && (
        <div className="px-3.5 py-2.5 border-b border-border bg-card shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-sm font-semibold text-foreground tracking-tight">Features</span>
              <span
                className="px-2 py-0.5 rounded-full font-mono text-xs font-semibold bg-muted text-foreground border border-border tabular-nums"
                data-testid="features-total-chip"
              >
                {counts.visibleTotal}
              </span>
              {isPreviewDataMode && (
                <span className="px-1.5 py-0.5 rounded text-xs font-medium bg-amber-500/15 text-amber-500 border border-amber-500/30">
                  Preview data
                </span>
              )}
            </div>

            {onCollapse && (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={onCollapse}
                className="size-7 text-muted-foreground hover:text-foreground cursor-pointer shrink-0"
                aria-label="Collapse features panel"
              >
                <PanelLeftClose className="size-4" />
              </Button>
            )}
          </div>
          <p
            className="text-xs text-muted-foreground leading-4 mt-0.5 truncate"
            data-testid="features-scope-line"
          >
            Scope: {activeSiteScope}
          </p>
        </div>
      )}

      {/* 2. Fixed Search & Filter Chip Row ("Without location" only; Site follows shell per W8) */}
      <div className="p-3 border-b border-border bg-card shrink-0 space-y-2">
        <div className="relative flex items-center">
          <Search className="absolute left-2.5 size-3.5 text-muted-foreground pointer-events-none" />
          <input
            ref={inputRef}
            type="text"
            value={rawInput}
            onChange={(e) => setRawInput(e.target.value)}
            placeholder="Search features"
            aria-label="Search features"
            className="w-full h-8 pl-8 pr-7 text-xs rounded-lg border border-border bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary font-sans"
          />
          {rawInput && (
            <button
              type="button"
              onClick={() => {
                setRawInput('');
                onSearchChange('');
                inputRef.current?.focus();
              }}
              className="absolute right-2 p-0.5 rounded text-muted-foreground hover:text-foreground cursor-pointer"
              aria-label="Clear search"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>

        {/* Without location chip: disabled with tooltip when count is 0 (W9) */}
        <div className="flex flex-wrap items-center gap-1.5">
          {counts.unlocatedInScopeCount === 0 && !withoutLocationOnly ? (
            <Tooltip>
              <TooltipTrigger
                render={
                  <span className="inline-flex">
                    <button
                      type="button"
                      disabled
                      aria-disabled="true"
                      className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md border border-border bg-popover text-muted-foreground text-xs font-medium opacity-50 cursor-not-allowed"
                      data-testid="filter-without-location-chip"
                    >
                      <MapPinOff className="size-3 shrink-0" />
                      <span>Without location (0)</span>
                    </button>
                  </span>
                }
              />
              <TooltipContent side="bottom" className="text-xs bg-popover text-popover-foreground border border-border">
                No records without location
              </TooltipContent>
            </Tooltip>
          ) : (
            <button
              type="button"
              onClick={onToggleWithoutLocation}
              aria-pressed={withoutLocationOnly}
              className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md border text-xs font-medium transition-colors cursor-pointer ${
                withoutLocationOnly
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-popover text-muted-foreground border-border hover:text-foreground hover:bg-muted'
              }`}
              data-testid="filter-without-location-chip"
            >
              <MapPinOff className="size-3 shrink-0" />
              <span>Without location ({counts.unlocatedInScopeCount})</span>
            </button>
          )}
        </div>

        {/* Count Reconciliation Bar with actionable "Show" link for hidden layers (W10) */}
        {counts.isFilteredSubset && (
          <div
            className="text-xs text-muted-foreground flex items-center justify-between gap-2 pt-0.5 flex-wrap"
            data-testid="features-subset-summary"
          >
            <span>
              Showing <span className="font-mono font-semibold text-foreground">{counts.visibleTotal}</span> of{' '}
              <span className="font-mono text-foreground">{counts.totalInScope}</span>
              {counts.hiddenByLayersCount > 0 ? (
                <>
                  {' · '}
                  <span>{counts.hiddenByLayersCount} hidden by layers</span>
                </>
              ) : counts.subsetReason ? (
                ` (${counts.subsetReason})`
              ) : null}
            </span>
            {counts.hiddenByLayersCount > 0 && onOpenLayersForHidden && (
              <button
                type="button"
                onClick={() => onOpenLayersForHidden(counts.hiddenLayerKeys[0] ?? null)}
                className="text-xs font-medium text-primary hover:underline cursor-pointer shrink-0"
                data-testid="show-hidden-layers-btn"
              >
                Show
              </button>
            )}
          </div>
        )}
      </div>

      {/* 3. Virtualized List Area with Sticky Group Header */}
      <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden bg-popover">
        {isLoading ? (
          <div className="p-3 space-y-2" data-testid="features-loading-skeleton">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="h-11 flex items-center gap-2.5 px-2">
                <Skeleton className="size-6 rounded-full shrink-0" />
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-3 w-28" />
                  <Skeleton className="h-2.5 w-20" />
                </div>
              </div>
            ))}
          </div>
        ) : virtualRows.length === 0 ? (
          <div
            className="flex-1 flex flex-col items-center justify-center p-6 text-center gap-2"
            data-testid="features-empty-state"
          >
            <SearchX className="size-6 text-muted-foreground" />
            <p className="text-sm font-semibold text-foreground">
              {isSearching || withoutLocationOnly
                ? 'No features match'
                : 'No features in this scope'}
            </p>
            <p className="text-xs text-muted-foreground max-w-[240px]">
              {isSearching
                ? 'Try another code, name, category, or site.'
                : withoutLocationOnly
                ? 'All visible features in this scope have coordinates.'
                : 'Enable layers or switch site scope to inspect features.'}
            </p>
            {(isSearching || withoutLocationOnly) && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setRawInput('');
                  onSearchChange('');
                  if (withoutLocationOnly) onToggleWithoutLocation();
                }}
                className="h-7 px-3 text-xs cursor-pointer mt-1"
              >
                Clear
              </Button>
            )}
          </div>
        ) : (
          <>
            {/* Pinned Sticky Group Header (visible when scrolled past a group header) */}
            {activeStickyHeaderRow && (
              <button
                type="button"
                onClick={() => toggleGroup(activeStickyHeaderRow.groupKey)}
                aria-expanded={!collapsedGroups[activeStickyHeaderRow.groupKey]}
                className="w-full h-9 px-3 flex items-center justify-between text-xs font-semibold text-foreground bg-card border-b border-border shrink-0 z-10 cursor-pointer hover:bg-muted transition-colors"
              >
                <span className="flex items-center gap-2">
                  {collapsedGroups[activeStickyHeaderRow.groupKey] ? (
                    <ChevronRight className="size-3.5 text-muted-foreground shrink-0" />
                  ) : (
                    <ChevronDown className="size-3.5 text-muted-foreground shrink-0" />
                  )}
                  {renderGroupIcon(activeStickyHeaderRow.groupKey)}
                  <span>{activeStickyHeaderRow.label}</span>
                </span>
                <span className="font-mono text-xs text-muted-foreground tabular-nums">
                  {activeStickyHeaderRow.count}
                </span>
              </button>
            )}

            {/* Virtualized Scroll Viewport */}
            <div
              ref={scrollContainerRef}
              onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
              tabIndex={0}
              onKeyDown={handleListKeyDown}
              role="listbox"
              aria-label="Features list"
              className="flex-1 min-h-0 overflow-y-auto focus:outline-none"
            >
              <div
                style={{
                  height: `${rowVirtualizer.getTotalSize()}px`,
                  width: '100%',
                  position: 'relative',
                }}
              >
                {virtualItems.map((vItem) => {
                  const row = virtualRows[vItem.index];
                  if (!row) return null;

                  if (row.rowKind === 'header') {
                    const isCollapsed = collapsedGroups[row.groupKey];
                    return (
                      <div
                        key={`hdr-${row.groupKey}`}
                        style={{
                          position: 'absolute',
                          top: 0,
                          left: 0,
                          width: '100%',
                          height: `${vItem.size}px`,
                          transform: `translateY(${vItem.start}px)`,
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => toggleGroup(row.groupKey)}
                          aria-expanded={!isCollapsed}
                          className="w-full h-9 px-3 flex items-center justify-between text-xs font-semibold text-foreground bg-card border-y border-border hover:bg-muted transition-colors cursor-pointer"
                        >
                          <span className="flex items-center gap-2">
                            {isCollapsed ? (
                              <ChevronRight className="size-3.5 text-muted-foreground shrink-0" />
                            ) : (
                              <ChevronDown className="size-3.5 text-muted-foreground shrink-0" />
                            )}
                            {renderGroupIcon(row.groupKey)}
                            <span>{row.label}</span>
                          </span>
                          <span className="font-mono text-xs text-muted-foreground tabular-nums">
                            {row.count}
                          </span>
                        </button>
                      </div>
                    );
                  }

                  const feature = row.feature;
                  const isSelected = selectedFeatureId === feature.id;
                  const isHovered = hoveredFeatureId === feature.id;
                  const isKbFocused = focusedIndex === vItem.index;
                  const secondary = getSecondaryLine(feature);

                  return (
                    <div
                      key={feature.id}
                      role="option"
                      aria-selected={isSelected}
                      style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        width: '100%',
                        height: `${vItem.size}px`,
                        transform: `translateY(${vItem.start}px)`,
                      }}
                      className="px-1.5 py-0.5"
                    >
                      <button
                        type="button"
                        onClick={() => onSelectFeature(feature)}
                        onMouseEnter={() => onHoverFeature(feature.id)}
                        onMouseLeave={() => onHoverFeature(null)}
                        className={`w-full h-10 px-2.5 rounded-lg flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-muted ring-1 ring-primary text-foreground'
                            : isHovered || isKbFocused
                            ? 'bg-muted text-foreground'
                            : 'hover:bg-muted text-foreground'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          {renderRowLeadingIcon(feature)}
                          <span className="flex flex-col min-w-0">
                            <span className="font-mono text-xs font-medium text-foreground truncate leading-tight">
                              {highlightMatch(feature.code, searchQuery)}
                            </span>
                            {secondary && (
                              <span className="text-xs text-muted-foreground truncate leading-tight">
                                {highlightMatch(secondary, searchQuery)}
                              </span>
                            )}
                          </span>
                        </span>

                        <span className="flex items-center gap-1.5 shrink-0">
                          {!feature.hasLocation && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-muted border border-border text-xs text-muted-foreground">
                              <MapPinOff className="size-3 shrink-0" />
                              <span>No location</span>
                            </span>
                          )}
                          <ChevronRight
                            className={`size-4 text-muted-foreground shrink-0 transition-opacity ${
                              isSelected || isHovered || isKbFocused ? 'opacity-100' : 'opacity-0'
                            }`}
                          />
                        </span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
