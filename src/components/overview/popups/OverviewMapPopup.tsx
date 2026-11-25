import React, { useEffect, useRef, useState } from 'react';
import { computePopupPlacement, type PlacementResult } from '@/lib/popupPlacement';
import { MapPopupShell } from './MapPopupShell';
import { EventPopupContent, EventPopupFooter } from './EventPopupContent';
import { DevicePopupContent, DevicePopupFooter } from './DevicePopupContent';
import { CasePopupContent, CasePopupFooter } from './CasePopupContent';
import { AssetPopupContent } from './AssetPopupContent';
import { PolePopupContent } from './PolePopupContent';
import { CableSpanPopupContent } from './CableSpanPopupContent';
import type { EntityType, ResolvedEntityData } from '@/lib/selection';
import { stagingAssets } from '@/data/overviewStagingFixtures';

export interface OverviewMapPopupProps {
  activePopup: {
    type: EntityType;
    id: string;
    unlocated?: boolean;
    data: ResolvedEntityData;
  } | null;
  anchorScreenPos: { x: number; y: number } | null;
  containerSize: { width: number; height: number };
  activePanel: 'attention' | 'assets' | null;
  onClose: () => void;
}

/**
 * Unified MapPopup component for all Overview entities (Event, Case, Device, Asset, Pole, Span).
 * - Fixed header, scrollable body with overflow shadows, fixed footer.
 * - Collision-aware placement strictly bounded inside the safe area (never clips under
 *   stats bar, bottom bar, bottom-left toolbar, or open right panel).
 */
export const OverviewMapPopup: React.FC<OverviewMapPopupProps> = ({
  activePopup,
  anchorScreenPos,
  containerSize,
  activePanel,
  onClose,
}) => {
  const popupRef = useRef<HTMLDivElement>(null);
  const [measuredSize, setMeasuredSize] = useState<{ width: number; height: number }>({
    width: 376,
    height: 360,
  });

  // Safe area insets inside map workspace:
  // - top: 12px margin below stats bar
  // - bottom: 68px clearance above 42px bottom-left toolbar + margins
  // - left: 12px margin
  // - right: 384px when right panel is open (320px panel + zoom controls + margins), else 64px
  const safeInsets = {
    top: 12,
    bottom: 68,
    left: 12,
    right: activePanel ? 384 : 64,
  };

  const maxPopupHeight = Math.max(
    220,
    Math.min(540, containerSize.height - safeInsets.top - safeInsets.bottom - 12)
  );

  // Measure actual rendered popup height/width so flip & shift collision handling is exact
  useEffect(() => {
    const el = popupRef.current;
    if (!el || !activePopup) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setMeasuredSize((prev) =>
          Math.abs(prev.width - rect.width) > 2 || Math.abs(prev.height - rect.height) > 2
            ? { width: Math.round(rect.width), height: Math.round(rect.height) }
            : prev
        );
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [activePopup]);

  if (!activePopup) return null;

  const effectiveSize = {
    width: Math.min(measuredSize.width, Math.max(280, containerSize.width - safeInsets.left - safeInsets.right)),
    height: Math.min(measuredSize.height, maxPopupHeight),
  };

  const placement: PlacementResult =
    activePopup.unlocated || !anchorScreenPos
      ? computePopupPlacement({
          marker: { x: -1, y: -1 },
          popupSize: effectiveSize,
          containerSize,
          insets: safeInsets,
        })
      : computePopupPlacement({
          marker: anchorScreenPos,
          popupSize: effectiveSize,
          containerSize,
          insets: safeInsets,
        });

  // Determine type chip, color, status badge (proper casing), body, and fixed footer
  const isStagingAsset =
    activePopup.type === 'asset' ||
    stagingAssets.some((a) => a.code === activePopup.id || a.id === activePopup.id);

  let typeChip = 'DEVICE';
  let typeColor: 'blue' | 'purple' | 'amber' | 'emerald' = 'blue';
  let badge: React.ReactNode = null;
  let body: React.ReactNode = null;
  let footer: React.ReactNode = undefined;

  if (activePopup.type === 'event') {
    typeChip = 'EVENT';
    typeColor = 'purple';
    const rawPriority = String(activePopup.data.event?.priority || 'Low');
    const normalizedPriority = rawPriority.charAt(0).toUpperCase() + rawPriority.slice(1).toLowerCase();
    // Exact casing matching Needs attention list: "Low priority" (not "low priority")
    badge = (
      <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold font-sans bg-sky-500/15 text-sky-400 border border-sky-500/30 shrink-0">
        {normalizedPriority} priority
      </span>
    );
    body = <EventPopupContent entity={activePopup.data} onClose={onClose} />;
    footer = <EventPopupFooter entity={activePopup.data} onClose={onClose} />;
  } else if (activePopup.type === 'case') {
    typeChip = 'CASE';
    typeColor = 'purple';
    const caseStatus = activePopup.data.caseItem?.status || 'In progress';
    const isOpenStatus = caseStatus === 'Open';
    badge = (
      <span
        className={`px-1.5 py-0.5 rounded text-[10px] font-semibold font-sans border shrink-0 ${
          isOpenStatus
            ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
            : 'bg-sky-500/15 text-sky-400 border-sky-500/30'
        }`}
      >
        {caseStatus}
      </span>
    );
    body = <CasePopupContent entity={activePopup.data} onClose={onClose} />;
    footer = <CasePopupFooter entity={activePopup.data} onClose={onClose} />;
  } else if (activePopup.type === 'device') {
    typeChip = 'DEVICE';
    typeColor = 'emerald';
    const devStatus = activePopup.data.deviceStatus || 'online';
    const label = devStatus.charAt(0).toUpperCase() + devStatus.slice(1);
    // Single connection status badge in header (no duplicate Online tag)
    badge = (
      <span
        className={`px-1.5 py-0.5 rounded text-[10px] font-semibold font-sans border shrink-0 ${
          devStatus === 'online'
            ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
            : devStatus === 'offline'
            ? 'bg-rose-500/15 text-rose-400 border-rose-500/30'
            : 'bg-muted text-muted-foreground border-border'
        }`}
      >
        {label}
      </span>
    );
    body = <DevicePopupContent entity={activePopup.data} onClose={onClose} />;
    footer = <DevicePopupFooter entity={activePopup.data} onClose={onClose} />;
  } else if (isStagingAsset) {
    const assetMatch = stagingAssets.find((a) => a.code === activePopup.id || a.id === activePopup.id);
    const isRt = assetMatch ? assetMatch.type === 'rt' : activePopup.id.startsWith('TPG_F');
    typeChip = isRt ? 'RT' : 'FDC';
    typeColor = isRt ? 'purple' : 'blue';
    badge = null;
    body = <AssetPopupContent entity={activePopup.data} />;
    footer = undefined; // No footer button per Section 2.7 & Section 8.5
  } else if (activePopup.type === 'pole') {
    typeChip = 'POLE';
    typeColor = 'blue';
    body = <PolePopupContent entity={activePopup.data} onClose={onClose} />;
  } else if (activePopup.type === 'span') {
    typeChip = 'CABLE';
    typeColor = 'amber';
    body = <CableSpanPopupContent entity={activePopup.data} onClose={onClose} />;
  }

  return (
    <MapPopupShell
      popupRef={popupRef}
      side={placement.side}
      tailOffset={placement.tailOffset}
      typeChip={typeChip}
      typeColor={typeColor}
      id={activePopup.id}
      badge={badge}
      unlocated={activePopup.unlocated}
      maxHeight={maxPopupHeight}
      onClose={onClose}
      footerActions={footer}
      style={{
        left: `${placement.x}px`,
        top: `${placement.y}px`,
      }}
    >
      {body}
    </MapPopupShell>
  );
};
