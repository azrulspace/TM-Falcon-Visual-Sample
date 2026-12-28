import React from 'react';
import { usePopupPlacement } from './usePopupPlacement';
import { MapPopupShell } from './MapPopupShell';
import { EventPopupContent, EventPopupFooter } from './EventPopupContent';
import { DevicePopupContent, DevicePopupFooter } from './DevicePopupContent';
import { CasePopupContent, CasePopupFooter } from './CasePopupContent';
import { NetworkPopupContent } from './NetworkPopupContent';
import { PolePopupContent } from './PolePopupContent';
import { CableSpanPopupContent } from './CableSpanPopupContent';
import { useEvents } from '@/contexts/EventsContext';
import { effectivePriority } from '@/data/eventSelectors';
import { threatById } from '@/features/threats/rules';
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
  const { events } = useEvents();
  const { popupRef, placement, maxHeight } = usePopupPlacement(activePopup, activePopup?.unlocated ? null : anchorScreenPos, containerSize, Boolean(activePanel));
  if (!activePopup) return null;

  const { type, id, data } = activePopup;
  let typeChip = 'Device';
  let typeColor: 'blue' | 'purple' | 'amber' | 'emerald' = 'blue';
  let badge: React.ReactNode = null;
  let subtitle: string | undefined;
  let body: React.ReactNode = null;
  let footer: React.ReactNode;

  if (type === 'event') {
    const event = events.find((item) => item.id === id);
    const level = event ? effectivePriority(event) : null;
    typeChip = 'Event';
    typeColor = 'purple';
    badge = level ? <PriorityBadge priority={level} label={`${level} priority`} showIcon={false} /> : <span className="shrink-0 text-xs text-muted-foreground">Not rated</span>;
    subtitle = event?.threatId ? `${threatById(event.threatId).name} · ${data.title}` : data.title;
    body = <EventPopupContent entity={data} onClose={onClose} />;
    footer = <EventPopupFooter entity={data} onClose={onClose} />;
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
      maxHeight={maxHeight}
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
