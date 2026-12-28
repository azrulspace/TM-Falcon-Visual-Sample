import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { ChevronDown, ChevronRight, Cpu, Search, SearchX, X } from 'lucide-react';
import { StatusBadge } from '@/components/common/StatusBadge';
import { useOverview } from '@/contexts/OverviewContext';
import { ASSET_LAYERS, CABLE_LAYERS } from '@/components/overview/networkLayers';
import { getOverviewNetwork } from '@/data/overviewNetwork';
import { stagingDevices } from '@/data/overviewStagingFixtures';
import { CategoryAvatar } from '@/features/assets/CategoryBadge';
import type { EntityType } from '@/lib/selection';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';
import { PanelHeader } from './PanelHeader';

interface PanelItem {
  id: string;
  title: string;
  subtitle?: string;
  badge?: React.ReactNode;
  type: EntityType;
  search: string;
}

interface PanelGroup {
  key: string;
  label: string;
  /** Icon of the group row and of its items. */
  icon: React.ReactNode;
  items: PanelItem[];
}

type ListRow = { kind: 'group'; group: PanelGroup; open: boolean } | { kind: 'item'; group: PanelGroup; item: PanelItem };

const deviceIcon = (
  <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-category-green text-primary-foreground" aria-hidden="true">
    <Cpu className="size-4" />
  </span>
);

/** The seven groups of the panel, in staging order: assets, cables, devices. */
function buildGroups(): PanelGroup[] {
  const { assets, cables } = getOverviewNetwork();
  return [
    ...ASSET_LAYERS.map((layer) => ({
      key: layer.key,
      label: layer.label,
      icon: <CategoryAvatar code={layer.label} colour={layer.colour} icon={layer.icon} className="size-7" />,
      items: assets.filter((asset) => asset.kind === layer.key).map((asset) => ({ id: asset.id, title: asset.code, type: 'asset' as const, search: `${asset.code} ${asset.name}`.toLowerCase() })),
    })),
    ...CABLE_LAYERS.filter((layer) => layer.count !== null).map((layer) => ({
      key: layer.key,
      label: layer.label,
      icon: <span className={cn('h-0.5 w-5 shrink-0 rounded-full', layer.swatch)} aria-hidden="true" />,
      items: cables.filter((cable) => cable.kind === layer.key).map((cable) => ({ id: cable.id, title: cable.code, type: 'span' as const, search: `${cable.code} ${cable.name}`.toLowerCase() })),
    })),
    {
      key: 'devices',
      label: 'Devices',
      icon: deviceIcon,
      items: stagingDevices.map((device) => ({
        id: device.id,
        title: device.id,
        subtitle: device.status === 'online' ? undefined : device.alias,
        badge: <StatusBadge status={device.status} label={device.connectivity} showIcon={false} />,
        type: 'device' as const,
        search: `${device.id} ${device.alias ?? ''} ${device.serial}`.toLowerCase(),
      })),
    },
  ];
}

/** Assets & devices: every record of the site in groups, also the ones without coordinates. */
export const AssetsAndDevicesPanel: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { selectEntity, selectedEntity, polesCount, cableSpansCount, devicesCount, onlineDevices, offlineDevices } = useOverview();
  const isTablet = useUiMode().resolvedMode === 'tablet';
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [openKeys, setOpenKeys] = useState<ReadonlySet<string>>(() => new Set(['devices']));
  const inputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const groups = useMemo(buildGroups, []);

  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim().toLowerCase()), 200);
    return () => clearTimeout(timer);
  }, [search]);

  const rows = useMemo<ListRow[]>(
    () =>
      groups.flatMap((group): ListRow[] => {
        const items = query ? group.items.filter((item) => item.search.includes(query)) : group.items;
        if (!items.length) return [];
        const open = Boolean(query) || openKeys.has(group.key);
        return [{ kind: 'group', group: { ...group, items }, open }, ...(open ? items.map((item): ListRow => ({ kind: 'item', group, item })) : [])];
      }),
    [groups, query, openKeys],
  );

  const itemHeight = isTablet ? 48 : 44;
  const virtualizer = useVirtualizer({ count: rows.length, getScrollElement: () => scrollRef.current, estimateSize: () => itemHeight, overscan: 12 });

  const toggle = (key: string) =>
    setOpenKeys((current) => {
      const next = new Set(current);
      if (!next.delete(key)) next.add(key);
      return next;
    });

  return (
    <div id="assets-and-devices-panel" className="flex max-h-full min-h-0 flex-col text-foreground" data-testid="assets-and-devices-panel">
      <PanelHeader title="Assets & devices" onClose={onClose}>
        <span className="flex items-center gap-2 font-mono text-xs tabular-nums text-muted-foreground">
          <span className="inline-flex items-center gap-1" title={`${onlineDevices} online`}>
            <span className="size-2 rounded-full bg-status-online" />
            {onlineDevices}
          </span>
          <span className="inline-flex items-center gap-1" title={`${offlineDevices} offline`}>
            <span className="size-2 rounded-full bg-status-offline" />
            {offlineDevices}
          </span>
        </span>
      </PanelHeader>
      <div className="shrink-0 space-y-2 border-y border-border p-3.5">
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            ref={inputRef}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            aria-label="Search features"
            placeholder="Search features"
            className={cn('w-full rounded-lg border border-input bg-background pl-8 pr-8 text-xs text-foreground placeholder:text-muted-foreground focus:outline-hidden focus:ring-1 focus:ring-primary', isTablet ? 'h-11' : 'h-9')}
          />
          {search && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => {
                setSearch('');
                inputRef.current?.focus();
              }}
              className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer rounded p-0.5 text-muted-foreground hover:text-foreground focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>
        <p className="text-xs text-muted-foreground">
          {polesCount.toLocaleString('en-US')} assets, {cableSpansCount.toLocaleString('en-US')} cables, {devicesCount} devices. Records without coordinates appear here only.
        </p>
      </div>
      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto" style={{ height: Math.max(rows.length, 3) * itemHeight }}>
        {rows.length === 0 ? (
          <div className="flex flex-col items-center gap-1.5 p-6 text-center text-xs text-muted-foreground">
            <SearchX className="size-5" />
            No features match this search.
          </div>
        ) : (
          <div className="relative w-full" style={{ height: virtualizer.getTotalSize() }}>
            {virtualizer.getVirtualItems().map((virtualRow) => {
              const row = rows[virtualRow.index];
              const position = { height: virtualRow.size, transform: `translateY(${virtualRow.start}px)` };
              const base = 'absolute left-0 top-0 flex w-full cursor-pointer items-center gap-3 border-b border-border px-3.5 text-left text-xs hover:bg-muted focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary';
              if (row.kind === 'group') {
                const Chevron = row.open ? ChevronDown : ChevronRight;
                return (
                  <button key={virtualRow.key} type="button" aria-expanded={row.open} onClick={() => toggle(row.group.key)} style={position} className={base}>
                    <Chevron className="size-3.5 shrink-0 text-muted-foreground" />
                    {row.group.icon}
                    <span className="text-sm font-semibold text-foreground">{row.group.label}</span>
                    <span className="ml-auto font-mono tabular-nums text-muted-foreground">{row.group.items.length}</span>
                  </button>
                );
              }
              const selected = selectedEntity?.id === row.item.id;
              return (
                <button key={virtualRow.key} type="button" aria-current={selected || undefined} onClick={() => selectEntity(row.item.type, row.item.id, { fly: true, source: 'panel' })} style={position} className={cn(base, 'bg-card', selected && 'bg-status-info-tint ring-1 ring-inset ring-primary')}>
                  {row.group.icon}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-mono font-semibold text-foreground">{row.item.title}</span>
                    {row.item.subtitle && <span className="block truncate text-muted-foreground">{row.item.subtitle}</span>}
                  </span>
                  {row.item.badge}
                  <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
