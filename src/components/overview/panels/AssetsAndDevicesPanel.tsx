import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Search,
  X,
  ChevronUp,
  ChevronDown,
  ChevronRight,
  Server,
  HardDrive,
  Cpu,
  MapPinOff,
  SearchX,
} from 'lucide-react';
import { useOverview } from '@/contexts/OverviewContext';
import {
  stagingDevices,
  stagingAssets,
} from '@/data/overviewStagingFixtures';

export interface AssetsAndDevicesPanelProps {
  onClose: () => void;
}

export const AssetsAndDevicesPanel: React.FC<AssetsAndDevicesPanelProps> = ({ onClose }) => {
  const { selectEntity, selectedEntity, selectedId, totalFeaturesCount } = useOverview();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const rowRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  const [rawSearch, setRawSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  // Group expansion states: RT & FDC collapsed by default, Devices expanded by default
  const [rtExpanded, setRtExpanded] = useState(false);
  const [fdcExpanded, setFdcExpanded] = useState(false);
  const [devicesExpanded, setDevicesExpanded] = useState(true);

  // Debounce search by 200ms
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(rawSearch.trim().toLowerCase());
    }, 200);
    return () => clearTimeout(timer);
  }, [rawSearch]);

  // 'F' keyboard shortcut to focus search input
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        (e.key === 'f' || e.key === 'F') &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Filter items in each group (code, name, alias, serial)
  const filteredRT = useMemo(() => {
    const list = stagingAssets.filter((a) => a.type === 'rt');
    if (!debouncedSearch) return list;
    return list.filter(
      (a) =>
        a.code.toLowerCase().includes(debouncedSearch) ||
        a.name.toLowerCase().includes(debouncedSearch) ||
        a.id.toLowerCase().includes(debouncedSearch)
    );
  }, [debouncedSearch]);

  const filteredFDC = useMemo(() => {
    const list = stagingAssets.filter((a) => a.type === 'fdc');
    if (!debouncedSearch) return list;
    return list.filter(
      (a) =>
        a.code.toLowerCase().includes(debouncedSearch) ||
        a.name.toLowerCase().includes(debouncedSearch) ||
        a.id.toLowerCase().includes(debouncedSearch)
    );
  }, [debouncedSearch]);

  const filteredDevices = useMemo(() => {
    if (!debouncedSearch) return stagingDevices;
    return stagingDevices.filter(
      (d) =>
        d.id.toLowerCase().includes(debouncedSearch) ||
        d.name.toLowerCase().includes(debouncedSearch) ||
        (d.alias && d.alias.toLowerCase().includes(debouncedSearch)) ||
        d.serial.toLowerCase().includes(debouncedSearch)
    );
  }, [debouncedSearch]);

  // Auto-expand collapsed groups that have search matches (Section 4.4)
  useEffect(() => {
    if (!debouncedSearch) return;
    if (filteredRT.length > 0) setRtExpanded(true);
    if (filteredFDC.length > 0) setFdcExpanded(true);
    if (filteredDevices.length > 0) setDevicesExpanded(true);
  }, [debouncedSearch, filteredRT.length, filteredFDC.length, filteredDevices.length]);

  // Auto-expand group and scroll selected row into view when selected from map or list (Section 4.5)
  useEffect(() => {
    const selId = selectedEntity?.id || selectedId;
    if (!selId) return;

    const isRt = stagingAssets.some((a) => a.type === 'rt' && a.code === selId);
    const isFdc = stagingAssets.some((a) => a.type === 'fdc' && a.code === selId);
    const isDev = stagingDevices.some((d) => d.id === selId || d.rawId === selId);

    if (isRt) setRtExpanded(true);
    if (isFdc) setFdcExpanded(true);
    if (isDev) setDevicesExpanded(true);

    requestAnimationFrame(() => {
      const rowEl = rowRefs.current.get(selId);
      if (rowEl) {
        rowEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
    });
  }, [selectedEntity?.id, selectedId]);

  const onlineCount = stagingDevices.filter((d) => d.connectivity === 'Online').length; // 2
  const totalCount = totalFeaturesCount; // 60
  const hasAnyResults =
    filteredRT.length > 0 || filteredFDC.length > 0 || filteredDevices.length > 0;

  return (
    <div
      id="assets-and-devices-panel"
      className="flex flex-col w-[320px] h-full max-h-full min-h-0 text-foreground select-none overflow-hidden bg-popover"
      data-testid="assets-and-devices-panel"
    >
      {/* 1. Fixed Header */}
      <div className="flex items-center justify-between h-[42px] px-3.5 border-b border-border shrink-0 bg-card">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-foreground tracking-tight">
            Assets &amp; devices
          </span>
          {/* Total Badge: 60 */}
          <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold font-mono bg-primary text-primary-foreground">
            {totalCount}
          </span>
          {/* Online green dot: • 2 */}
          <div className="flex items-center gap-1 pl-1" title={`${onlineCount} devices online`}>
            <span className="size-1.5 rounded-full bg-emerald-500" />
            <span className="text-[10px] font-mono font-medium text-emerald-400">
              {onlineCount}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-md text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
          aria-label="Collapse Assets and devices panel"
          title="Collapse panel"
        >
          <ChevronUp className="size-4" />
        </button>
      </div>

      {/* 2. Fixed Search Field & Helper Text */}
      <div className="p-3 pb-2.5 border-b border-border shrink-0 space-y-1.5 bg-card">
        <div className="relative flex items-center">
          <Search className="absolute left-2.5 size-3.5 text-muted-foreground pointer-events-none" />
          <input
            ref={searchInputRef}
            type="text"
            value={rawSearch}
            onChange={(e) => setRawSearch(e.target.value)}
            placeholder="Search features"
            aria-label="Search features"
            className="w-full h-8 pl-8 pr-7 text-xs rounded-lg border border-border bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary transition-all font-sans"
          />
          {rawSearch && (
            <button
              type="button"
              onClick={() => setRawSearch('')}
              className="absolute right-2 p-0.5 rounded text-muted-foreground hover:text-foreground cursor-pointer"
              aria-label="Clear search"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>
        <p className="text-[11px] text-muted-foreground leading-tight px-0.5">
          Records without coordinates appear here only.
        </p>
      </div>

      {/* 3. Single Scrollable List with Sticky Group Headers & Safe Bottom Padding */}
      <div className="flex-1 min-h-0 overflow-y-auto pb-4 bg-popover">
        {!hasAnyResults ? (
          <div className="flex flex-col items-center justify-center py-10 px-4 text-center gap-2">
            <SearchX className="size-6 text-muted-foreground/60" />
            <p className="text-xs font-medium text-foreground">No matching features</p>
            <p className="text-[11px] text-muted-foreground">
              Try a different asset code, device ID, alias, or serial number.
            </p>
            {rawSearch && (
              <button
                type="button"
                onClick={() => setRawSearch('')}
                className="text-xs font-medium text-primary hover:underline cursor-pointer mt-1"
              >
                Clear search
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-border/50">
            {/* ================= GROUP 1: RT (8) ================= */}
            {filteredRT.length > 0 && (
              <div>
                <button
                  type="button"
                  onClick={() => setRtExpanded((v) => !v)}
                  aria-expanded={rtExpanded}
                  className="sticky top-0 z-10 w-full h-9 px-3 flex items-center justify-between text-xs font-semibold text-foreground bg-card/95 backdrop-blur-xs hover:bg-muted/60 border-b border-border/40 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    {rtExpanded ? (
                      <ChevronDown className="size-3.5 text-muted-foreground shrink-0" />
                    ) : (
                      <ChevronRight className="size-3.5 text-muted-foreground shrink-0" />
                    )}
                    <span className="size-5 rounded-full bg-purple-600/90 text-white flex items-center justify-center shrink-0">
                      <Server className="size-2.5" />
                    </span>
                    <span>RT</span>
                  </div>
                  <span className="text-xs font-mono text-muted-foreground tabular-nums">
                    {filteredRT.length}
                  </span>
                </button>

                {rtExpanded && (
                  <div className="p-1.5 space-y-0.5">
                    {filteredRT.map((item) => {
                      const isSelected = Boolean(
                        selectedEntity && selectedEntity.id === item.code
                      );
                      return (
                        <div
                          key={item.code}
                          ref={(el) => {
                            if (el) rowRefs.current.set(item.code, el);
                            else rowRefs.current.delete(item.code);
                          }}
                          role="button"
                          tabIndex={0}
                          onClick={() =>
                            selectEntity('asset', item.code, {
                              fly: item.hasLocation,
                              source: 'panel',
                            })
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              selectEntity('asset', item.code, {
                                fly: item.hasLocation,
                                source: 'panel',
                              });
                            }
                          }}
                          className={`flex items-center justify-between px-2.5 py-2 rounded-lg transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-primary/15 ring-1 ring-primary/40 text-foreground'
                              : 'hover:bg-muted/50 text-foreground'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="size-5 rounded-full bg-purple-600 text-white flex items-center justify-center shrink-0">
                              <Server className="size-2.5" />
                            </span>
                            <span className="font-mono text-xs font-medium text-foreground truncate">
                              {item.code}
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0 ml-2">
                            {!item.hasLocation && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-medium bg-amber-500/10 text-amber-500 border border-amber-500/30">
                                <MapPinOff className="size-2.5" />
                                <span>No map location</span>
                              </span>
                            )}
                            <span className="text-[11px] font-medium text-muted-foreground">
                              RT
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* ================= GROUP 2: FDC (50) ================= */}
            {filteredFDC.length > 0 && (
              <div>
                <button
                  type="button"
                  onClick={() => setFdcExpanded((v) => !v)}
                  aria-expanded={fdcExpanded}
                  className="sticky top-0 z-10 w-full h-9 px-3 flex items-center justify-between text-xs font-semibold text-foreground bg-card/95 backdrop-blur-xs hover:bg-muted/60 border-b border-border/40 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    {fdcExpanded ? (
                      <ChevronDown className="size-3.5 text-muted-foreground shrink-0" />
                    ) : (
                      <ChevronRight className="size-3.5 text-muted-foreground shrink-0" />
                    )}
                    <span className="size-5 rounded-full bg-blue-600/90 text-white flex items-center justify-center shrink-0">
                      <HardDrive className="size-2.5" />
                    </span>
                    <span>FDC</span>
                  </div>
                  <span className="text-xs font-mono text-muted-foreground tabular-nums">
                    {filteredFDC.length}
                  </span>
                </button>

                {fdcExpanded && (
                  <div className="p-1.5 space-y-0.5">
                    {filteredFDC.map((item) => {
                      const isSelected = Boolean(
                        selectedEntity && selectedEntity.id === item.code
                      );
                      return (
                        <div
                          key={item.code}
                          ref={(el) => {
                            if (el) rowRefs.current.set(item.code, el);
                            else rowRefs.current.delete(item.code);
                          }}
                          role="button"
                          tabIndex={0}
                          onClick={() =>
                            selectEntity('asset', item.code, {
                              fly: item.hasLocation,
                              source: 'panel',
                            })
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              selectEntity('asset', item.code, {
                                fly: item.hasLocation,
                                source: 'panel',
                              });
                            }
                          }}
                          className={`flex items-center justify-between px-2.5 py-2 rounded-lg transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-primary/15 ring-1 ring-primary/40 text-foreground'
                              : 'hover:bg-muted/50 text-foreground'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="size-5 rounded-full bg-blue-600 text-white flex items-center justify-center shrink-0">
                              <HardDrive className="size-2.5" />
                            </span>
                            <span className="font-mono text-xs font-medium text-foreground truncate">
                              {item.code}
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0 ml-2">
                            {!item.hasLocation && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-medium bg-amber-500/10 text-amber-500 border border-amber-500/30">
                                <MapPinOff className="size-2.5" />
                                <span>No map location</span>
                              </span>
                            )}
                            <span className="text-[11px] font-medium text-muted-foreground">
                              FDC
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* ================= GROUP 3: Devices (2) [Expanded by default] ================= */}
            {filteredDevices.length > 0 && (
              <div>
                <button
                  type="button"
                  onClick={() => setDevicesExpanded((v) => !v)}
                  aria-expanded={devicesExpanded}
                  className="sticky top-0 z-10 w-full h-9 px-3 flex items-center justify-between text-xs font-semibold text-foreground bg-card/95 backdrop-blur-xs hover:bg-muted/60 border-b border-border/40 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    {devicesExpanded ? (
                      <ChevronDown className="size-3.5 text-muted-foreground shrink-0" />
                    ) : (
                      <ChevronRight className="size-3.5 text-muted-foreground shrink-0" />
                    )}
                    <span className="size-5 rounded-full bg-emerald-600/90 text-white flex items-center justify-center shrink-0">
                      <Cpu className="size-2.5" />
                    </span>
                    <span>Devices</span>
                  </div>
                  <span className="text-xs font-mono text-muted-foreground tabular-nums">
                    {filteredDevices.length}
                  </span>
                </button>

                {devicesExpanded && (
                  <div className="p-1.5 space-y-1">
                    {filteredDevices.map((dev) => {
                      const isSelected = Boolean(
                        (selectedEntity &&
                          (selectedEntity.id === dev.id || selectedEntity.rawId === dev.rawId)) ||
                          (selectedId && (selectedId === dev.id || selectedId === dev.rawId))
                      );

                      return (
                        <div
                          key={dev.id}
                          ref={(el) => {
                            if (el) rowRefs.current.set(dev.id, el);
                            else rowRefs.current.delete(dev.id);
                          }}
                          role="button"
                          tabIndex={0}
                          onClick={() =>
                            selectEntity('device', dev.id, {
                              fly: dev.hasLocation,
                              source: 'panel',
                            })
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              selectEntity('device', dev.id, {
                                fly: dev.hasLocation,
                                source: 'panel',
                              });
                            }
                          }}
                          className={`flex items-center justify-between px-2.5 py-2 rounded-lg border transition-colors cursor-pointer ${
                            isSelected
                              ? 'border-primary/50 bg-primary/15 shadow-xs'
                              : 'border-transparent hover:bg-muted/50'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0 pr-1">
                            <Cpu className="size-3.5 text-primary shrink-0" />
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="font-mono text-xs font-semibold text-foreground truncate">
                                {dev.name}
                              </span>
                              {dev.alias && (
                                <span className="font-mono text-[11px] text-muted-foreground truncate">
                                  {dev.alias}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-medium font-sans bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                              {dev.connectivity}
                            </span>
                            <ChevronRight className="size-3.5 text-muted-foreground/60" />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
