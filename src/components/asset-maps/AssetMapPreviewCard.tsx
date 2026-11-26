import React, { useMemo } from 'react';
import { ArrowRight, MapPin, MapPinOff, Cable } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { MapPopupShell } from '@/components/overview/popups/MapPopupShell';
import { DeviceConnectivityBadge } from '@/components/assets/devices/DeviceStateBadge';
import { PriorityBadge } from '@/components/common/PriorityBadge';
import { computePopupPlacement } from '@/lib/popupPlacement';
import { CABLE_TYPE_META, POINT_ASSET_META } from '@/components/map/mapConfig';
import type { AssetMapFeature } from '@/data/assetMapData';

export interface AssetMapPreviewCardProps {
  feature: AssetMapFeature;
  anchorPos: { x: number; y: number } | null;
  containerSize: { width: number; height: number };
  leftPanelOpen: boolean;
  onOpenDetails: () => void;
  onClose: () => void;
}

function getTypeChipProps(feature: AssetMapFeature): {
  typeChip: string;
  typeColor: 'blue' | 'purple' | 'amber' | 'emerald';
} {
  if (feature.kind === 'asset') {
    return {
      typeChip: feature.assetType,
      typeColor: feature.assetType === 'RT' || feature.assetType === 'ROL' ? 'purple' : 'blue',
    };
  }
  if (feature.kind === 'cable') {
    return {
      typeChip: feature.cableType,
      typeColor: feature.cableType === 'FCBL' ? 'emerald' : 'purple',
    };
  }
  if (feature.kind === 'device') {
    return {
      typeChip: 'Device',
      typeColor: 'emerald',
    };
  }
  return {
    typeChip: 'Event',
    typeColor: 'amber',
  };
}

/**
 * Compact anchored preview card shown when a feature is selected on the map canvas.
 * Reuses Overview's MapPopupShell and computePopupPlacement for identical visual tokens,
 * caret alignment, safe-area clamping, and tablet portrait bottom-drawer fallback.
 */
export const AssetMapPreviewCard: React.FC<AssetMapPreviewCardProps> = ({
  feature,
  anchorPos,
  containerSize,
  leftPanelOpen,
  onOpenDetails,
  onClose,
}) => {
  const { typeChip, typeColor } = getTypeChipProps(feature);

  const placement = useMemo(() => {
    const marker = anchorPos ?? { x: 0, y: 0 };
    return computePopupPlacement({
      marker,
      popupSize: { width: 340, height: 184 },
      containerSize: {
        width: Math.max(360, containerSize.width),
        height: Math.max(360, containerSize.height),
      },
      insets: {
        top: 16,
        right: 16,
        bottom: 76,
        left: leftPanelOpen ? 388 : 16,
      },
    });
  }, [anchorPos, containerSize, leftPanelOpen]);

  const categoryText =
    feature.kind === 'asset'
      ? POINT_ASSET_META[feature.assetType].categoryLabel
      : feature.kind === 'cable'
      ? CABLE_TYPE_META[feature.cableType].categoryLabel
      : feature.category;

  const badge =
    feature.kind === 'device' ? (
      feature.isInstalled ? (
        <DeviceConnectivityBadge state={feature.connectivityState} size="xs" />
      ) : (
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-muted text-muted-foreground border border-border">
          Not installed
        </span>
      )
    ) : feature.kind === 'event' ? (
      <PriorityBadge priority={feature.priority} size="sm" />
    ) : undefined;

  const showDistinctName =
    feature.kind === 'event'
      ? Boolean(feature.title)
      : Boolean(feature.name && feature.name !== feature.code);

  return (
    <MapPopupShell
      side={placement.side}
      tailOffset={placement.tailOffset}
      typeChip={typeChip}
      typeColor={typeColor}
      id={feature.code}
      badge={badge}
      unlocated={!feature.hasLocation}
      onClose={onClose}
      style={{
        left: `${placement.x}px`,
        top: `${placement.y}px`,
      }}
      className="w-[340px]"
      footerActions={
        <div className="w-full flex items-center justify-between gap-2">
          <span className="text-xs text-muted-foreground truncate">
            {feature.hasLocation ? feature.site : 'Without map location'}
          </span>
          <Button
            size="sm"
            onClick={onOpenDetails}
            className="h-8 px-3 text-xs font-semibold gap-1.5 cursor-pointer shrink-0"
            data-testid="preview-open-details-btn"
          >
            <span>Open details</span>
            <ArrowRight className="size-3.5" />
          </Button>
        </div>
      }
    >
      <div className="space-y-2" data-testid="asset-map-preview-card">
        {showDistinctName && (
          <p className="text-sm font-semibold text-foreground leading-snug">
            {feature.kind === 'event' ? feature.title : feature.name}
          </p>
        )}

        <div className="space-y-1 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground shrink-0">Category</span>
            <span className="font-medium text-foreground truncate text-right">{categoryText}</span>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground shrink-0">Site</span>
            <span className="inline-flex items-center gap-1 font-medium text-foreground truncate text-right">
              {feature.hasLocation ? (
                <MapPin className="size-3 text-muted-foreground shrink-0" />
              ) : (
                <MapPinOff className="size-3 text-muted-foreground shrink-0" />
              )}
              <span className="truncate">{feature.site}</span>
            </span>
          </div>

          {feature.kind === 'asset' && feature.parentCableCode && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground shrink-0">Parent cable</span>
              <span className="inline-flex items-center gap-1 font-mono font-medium text-foreground">
                <Cable className="size-3 text-muted-foreground shrink-0" />
                <span>
                  {feature.parentCableType
                    ? `${feature.parentCableType} · ${feature.parentCableCode}`
                    : feature.parentCableCode}
                </span>
              </span>
            </div>
          )}
        </div>
      </div>
    </MapPopupShell>
  );
};
