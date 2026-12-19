import React, { useEffect, useRef, useState } from 'react';
import { computePopupPlacement, POPUP_HEIGHT_SHARE, type PlacementResult } from '@/lib/popupPlacement';
import { MapPopupShell } from './MapPopupShell';
import { EventPopupContent } from './EventPopupContent';
import { DevicePopupContent, DevicePopupFooter } from './DevicePopupContent';
import { CasePopupContent, CasePopupFooter } from './CasePopupContent';
import { NetworkPopupContent } from './NetworkPopupContent';
import { PolePopupContent } from './PolePopupContent';
import { CableSpanPopupContent } from './CableSpanPopupContent';
import type { EntityType, ResolvedEntityData } from '@/lib/selection';
import { CaseStatusBadge } from '@/components/common/CaseStatusBadge';
import { PriorityBadge } from '@/components/common/PriorityBadge';
import { cn } from '@/lib/utils';

export interface OverviewMapPopupProps {
  activePopup: {
    type: EntityType;
    id: string;
    unlocated?: boolean;
    data: ResolvedEntityData;
  } | null;
  anchorScreenPos: { x: number; y: number } | null;
  containerSize: { width: number; height: number };
  activePanel: 'attention' | 'assets' | 'field' | null;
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
  // - right: 416px when right panel is open (352px panel + zoom controls + margins), else 64px
  const safeInsets = {
    top: 12,
    bottom: 68,
    left: 12,
    right: activePanel ? 416 : 64,
  };

  // At most 65% of the map, so the marker it points at stays in view below it.
  const maxPopupHeight = Math.max(220, Math.min(600, containerSize.height * POPUP_HEIGHT_SHARE));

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

  const { type, id, data } = activePopup;
  let typeChip = 'Device';
  let typeColor: 'blue' | 'purple' | 'amber' | 'emerald' = 'blue';
  let badge: React.ReactNode = null;
  let subtitle: string | undefined;
  let body: React.ReactNode = null;
  let footer: React.ReactNode;

  if (type === 'event') {
    const priority = String(data.event?.priority || 'Low');
    const level = priority.charAt(0).toUpperCase() + priority.slice(1).toLowerCase();
    typeChip = 'Event';
    typeColor = 'purple';
    badge = <PriorityBadge priority={level} label={`${level} priority`} showIcon={false} />;
    subtitle = data.title;
    body = <EventPopupContent entity={data} onClose={onClose} />;
  } else if (type === 'device') {
    const status = data.deviceStatus || 'offline';
    badge = <span className={cn('size-2 shrink-0 rounded-full', status === 'online' ? 'bg-status-online' : status === 'offline' ? 'bg-status-offline' : 'bg-status-stale')} title={status.charAt(0).toUpperCase() + status.slice(1)} />;
    body = <DevicePopupContent entity={data} onClose={onClose} />;
    footer = <DevicePopupFooter entity={data} onClose={onClose} />;
  } else if (type === 'case') {
    typeChip = 'Case';
    typeColor = 'purple';
    badge = data.caseItem ? <CaseStatusBadge status={data.caseItem.status} /> : null;
    body = <CasePopupContent entity={data} onClose={onClose} />;
    footer = <CasePopupFooter entity={data} onClose={onClose} />;
  } else if (data.data?.category) {
    // A record of the network: the chip is its class, the title its code.
    typeChip = String(data.data.group);
    typeColor = type === 'span' ? 'amber' : 'blue';
    body = <NetworkPopupContent entity={data} />;
  } else if (type === 'span') {
    typeChip = 'Cable';
    typeColor = 'amber';
    body = <CableSpanPopupContent entity={data} onClose={onClose} />;
  } else {
    typeChip = 'Pole';
    body = <PolePopupContent entity={data} onClose={onClose} />;
  }

  return (
    <MapPopupShell
      popupRef={popupRef}
      side={placement.side}
      tailOffset={placement.tailOffset}
      typeChip={typeChip}
      typeColor={typeColor}
      id={String(data.data?.code ?? id)}
      subtitle={subtitle}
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
