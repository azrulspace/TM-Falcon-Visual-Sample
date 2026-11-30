import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  X,
  Copy,
  Crosshair,
  Link2,
  ChevronRight,
  MapPinOff,
  Cable,
  Cpu,
  Video,
  Clock,
  Maximize2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { DeviceConnectivityBadge } from '@/components/assets/devices/DeviceStateBadge';
import { PriorityBadge } from '@/components/common/PriorityBadge';
import { EvidenceViewer } from '@/components/evidence/EvidenceViewer';
import {
  CABLE_TYPE_META,
  MAP_Z_INDEX,
  POINT_ASSET_META,
} from '@/components/map/mapConfig';
import { AssetMapTypeIcon } from './AssetMapTypeIcon';
import { useUiMode } from '@/hooks/useUiMode';
import { useToast } from '@/contexts/ToastContext';
import { formatCoordinates } from '@/lib/geo';
import { formatOverviewPopupMYT, formatOverviewRelativeMYT } from '@/lib/dateTime';
import { getLastContactFreshness } from '@/data/deviceSelectors';
import type { AssetMapFeature } from '@/data/assetMapData';
import { AssetRiskBadge } from '@/features/tags/asset/AssetRiskBadge';
import { AssetTagsCard } from '@/features/tags/asset/AssetTagsCard';
import { AssetReference } from '@/features/assets/AssetReference';
import { tagsPreview } from '@/features/tags/store';

export interface AssetMapInspectorProps {
  feature: AssetMapFeature | null;
  allFeatures: AssetMapFeature[];
  onClose: () => void;
  onFlyToFeature: (feature: AssetMapFeature) => void;
  onSelectRelatedFeature: (featureId: string) => void;
}

function formatLength(meters: number): string {
  if (meters >= 1000) {
    return `${(meters / 1000).toFixed(2)} km`;
  }
  return `${Math.round(meters)} m`;
}

/**
 * Consistent 44px horizontal definition row (Section 5.3 / W11):
 * label left (12/16 tertiary), value right (14/20 primary), single 1px border divider.
 */
const DefinitionRow: React.FC<{
  label: string;
  children: React.ReactNode;
}> = ({ label, children }) => (
  <div className="min-h-[44px] py-2 flex items-center justify-between gap-3">
    <dt className="text-xs text-muted-foreground leading-4 shrink-0">{label}</dt>
    <dd className="text-sm text-foreground leading-5 text-right min-w-0 flex items-center justify-end gap-1.5">
      {children}
    </dd>
  </div>
);

/**
 * Compact floating 360px inspector card anchored top-right (Section 4.2 & 5.3 / W5 & W11),
 * sized strictly to its content with max-height constrained to viewport minus 16px margins.
 * Switches to a right Sheet on tablet viewports (< 1280px).
 */
export const AssetMapInspector: React.FC<AssetMapInspectorProps> = ({
  feature,
  allFeatures,
  onClose,
  onFlyToFeature,
  onSelectRelatedFeature,
}) => {
  const navigate = useNavigate();
  const { addToast } = useToast();
  const { resolvedMode, viewportWidth } = useUiMode();
  const isSheetMode = resolvedMode === 'tablet' || viewportWidth < 1280;

  useEffect(() => {
    if (!feature) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [feature, onClose]);

  if (!feature) return null;

  const copyText = (value: string, label: string) => {
    navigator.clipboard?.writeText(value);
    addToast('info', `${label} copied: ${value}`);
  };

  const handleCopyFeatureLink = () => {
    const url = `${window.location.origin}/assets/maps?feature=${encodeURIComponent(feature.code)}`;
    navigator.clipboard?.writeText(url);
    addToast('info', `Link copied for ${feature.code}`);
  };

  const findFeatureByCode = (code: string): AssetMapFeature | undefined =>
    allFeatures.find((f) => f.id === code || f.code === code);

  // Header icon container (unified 24px AssetMapTypeIcon) + type chip (Section 5.2 & 5.3)
  const renderHeaderTypeIndicator = () => {
    if (feature.kind === 'asset') {
      const meta = POINT_ASSET_META[feature.assetType];
      return (
        <span className="inline-flex items-center gap-1.5 shrink-0">
          <AssetMapTypeIcon kind={feature.assetType} />
          <span
            className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-semibold border ${meta.badgeClass}`}
          >
            {meta.code}
          </span>
        </span>
      );
    }
    if (feature.kind === 'cable') {
      const meta = CABLE_TYPE_META[feature.cableType];
      return (
        <span className="inline-flex items-center gap-1.5 shrink-0">
          <AssetMapTypeIcon kind={feature.cableType} />
          <span
            className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-semibold border ${meta.badgeClass}`}
          >
            {meta.code}
          </span>
        </span>
      );
    }
    if (feature.kind === 'device') {
      return (
        <span className="inline-flex items-center gap-1.5 shrink-0">
          <AssetMapTypeIcon kind="DEVICES" />
          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-semibold border border-border bg-muted text-foreground">
            Device
          </span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 shrink-0">
        <AssetMapTypeIcon kind="EVENT" />
        <span className="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-semibold border border-primary/45 bg-primary/15 text-primary">
          Event
        </span>
      </span>
    );
  };

  const renderCoordinatesRow = (coords: { lat: number; lng: number } | null, hasLoc: boolean) => (
    <DefinitionRow label="Coordinates">
      {hasLoc && coords ? (
        <>
          <span className="font-mono text-sm text-foreground tabular-nums truncate">
            {formatCoordinates(coords)}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => copyText(formatCoordinates(coords), 'Coordinates')}
            aria-label="Copy coordinates"
            className="size-7 text-muted-foreground hover:text-foreground cursor-pointer shrink-0"
          >
            <Copy className="size-3.5" />
          </Button>
        </>
      ) : (
        <span className="text-xs text-muted-foreground">No location</span>
      )}
    </DefinitionRow>
  );

  const renderPointAssetBody = () => {
    if (feature.kind !== 'asset') return null;
    const meta = POINT_ASSET_META[feature.assetType];
    const showDistinctName = Boolean(feature.name && feature.name !== feature.code);
    const parentCable = feature.parentCableCode
      ? findFeatureByCode(feature.parentCableCode)
      : undefined;
    const connectedCables = (feature.connectedCableCodes || []).filter(
      (c) => c !== feature.parentCableCode
    );
    const linkedDevices = feature.linkedDeviceIds || [];
    const hasRelations =
      Boolean(feature.parentCableCode) || connectedCables.length > 0 || linkedDevices.length > 0;

    return (
      <div className="divide-y divide-border">
        {!feature.hasLocation && (
          <div
            className="py-2.5 flex items-center gap-2 text-xs text-muted-foreground"
            data-testid="inspector-no-location-notice"
          >
            <MapPinOff className="size-3.5 shrink-0" />
            <span>No map coordinates recorded. Map actions unavailable.</span>
          </div>
        )}

        <dl className="divide-y divide-border">
          {showDistinctName && (
            <DefinitionRow label="Name">
              <span className="truncate" title={feature.name}>
                {feature.name}
              </span>
            </DefinitionRow>
          )}

          <DefinitionRow label="Category">
            <span className="truncate" title={meta.categoryLabel}>
              {meta.categoryLabel}
            </span>
          </DefinitionRow>

          <DefinitionRow label="Feature state">
            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium bg-muted text-foreground border border-border">
              {feature.featureState}
            </span>
          </DefinitionRow>

          <DefinitionRow label="Site">
            <span className="truncate">{feature.site}</span>
          </DefinitionRow>

          {tagsPreview && feature.assetType !== 'ROL' && (
            <DefinitionRow label="Risk">
              <AssetRiskBadge assetId={feature.id} />
            </DefinitionRow>
          )}

          {renderCoordinatesRow(feature.coordinates, feature.hasLocation)}
        </dl>

        {hasRelations && (
          <div className="pt-2.5 pb-1 space-y-2">
            <span className="text-xs text-muted-foreground block">Relations</span>
            <div className="space-y-1">
              {feature.parentCableCode && (
                <button
                  type="button"
                  onClick={() => parentCable && onSelectRelatedFeature(parentCable.id)}
                  disabled={!parentCable}
                  className="w-full h-9 px-2.5 rounded-lg border border-border bg-card hover:bg-muted flex items-center justify-between gap-2 text-left transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <Cable className="size-3.5 text-muted-foreground shrink-0" />
                    <span className="font-mono text-xs font-medium text-foreground truncate">
                      {feature.parentCableType
                        ? `${feature.parentCableType} · ${feature.parentCableCode}`
                        : feature.parentCableCode}
                    </span>
                  </span>
                  {parentCable && (
                    <ChevronRight className="size-4 text-muted-foreground shrink-0" />
                  )}
                </button>
              )}

              {connectedCables.map((code) => {
                const target = findFeatureByCode(code);
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => target && onSelectRelatedFeature(target.id)}
                    disabled={!target}
                    className="w-full h-9 px-2.5 rounded-lg border border-border bg-card hover:bg-muted flex items-center justify-between gap-2 text-left transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <span className="font-mono text-xs text-foreground truncate">{code}</span>
                    {target && <ChevronRight className="size-4 text-muted-foreground shrink-0" />}
                  </button>
                );
              })}

              {linkedDevices.map((devId) => {
                const target = findFeatureByCode(devId);
                return (
                  <button
                    key={devId}
                    type="button"
                    onClick={() => target && onSelectRelatedFeature(target.id)}
                    disabled={!target}
                    className="w-full h-9 px-2.5 rounded-lg border border-border bg-card hover:bg-muted flex items-center justify-between gap-2 text-left transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <Cpu className="size-3.5 text-muted-foreground shrink-0" />
                      <span className="font-mono text-xs text-foreground truncate">{devId}</span>
                    </span>
                    {target && <ChevronRight className="size-4 text-muted-foreground shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderCableBody = () => {
    if (feature.kind !== 'cable') return null;
    const meta = CABLE_TYPE_META[feature.cableType];
    const showDistinctName = Boolean(feature.name && feature.name !== feature.code);
    const fromTarget = feature.fromCode ? findFeatureByCode(feature.fromCode) : undefined;
    const toTarget = feature.toCode ? findFeatureByCode(feature.toCode) : undefined;
    const hasEndpoints = Boolean(feature.fromCode || feature.toCode);

    return (
      <div className="divide-y divide-border">
        <dl className="divide-y divide-border">
          {showDistinctName && (
            <DefinitionRow label="Name">
              <span className="truncate">{feature.name}</span>
            </DefinitionRow>
          )}
          <DefinitionRow label="Category">
            <span className="truncate">{meta.categoryLabel}</span>
          </DefinitionRow>
          <DefinitionRow label="Feature state">
            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium bg-muted text-foreground border border-border">
              {feature.featureState}
            </span>
          </DefinitionRow>
          <DefinitionRow label="Site">
            <span className="truncate">{feature.site}</span>
          </DefinitionRow>
          {typeof feature.lengthMeters === 'number' && (
            <DefinitionRow label="Length">
              <span className="font-mono tabular-nums">{formatLength(feature.lengthMeters)}</span>
            </DefinitionRow>
          )}
        </dl>

        {hasEndpoints && (
          <div className="pt-2.5 pb-1 space-y-2">
            <span className="text-xs text-muted-foreground block">Endpoints</span>
            <div className="grid grid-cols-2 gap-2">
              {feature.fromCode && (
                <button
                  type="button"
                  disabled={!fromTarget}
                  onClick={() => fromTarget && onSelectRelatedFeature(fromTarget.id)}
                  className="px-2.5 py-2 rounded-lg border border-border bg-card hover:bg-muted text-left transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-default"
                >
                  <span className="text-xs text-muted-foreground block">From</span>
                  <span className="font-mono text-xs font-semibold text-foreground truncate block mt-0.5">
                    {feature.fromCode}
                  </span>
                </button>
              )}
              {feature.toCode && (
                <button
                  type="button"
                  disabled={!toTarget}
                  onClick={() => toTarget && onSelectRelatedFeature(toTarget.id)}
                  className="px-2.5 py-2 rounded-lg border border-border bg-card hover:bg-muted text-left transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-default"
                >
                  <span className="text-xs text-muted-foreground block">To</span>
                  <span className="font-mono text-xs font-semibold text-foreground truncate block mt-0.5">
                    {feature.toCode}
                  </span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderDeviceBody = () => {
    if (feature.kind !== 'device') return null;
    const freshness = getLastContactFreshness(feature.lastContactAt, feature.connectivityState);

    return (
      <div className="divide-y divide-border">
        {!feature.hasLocation && (
          <div
            className="py-2.5 flex items-center gap-2 text-xs text-muted-foreground"
            data-testid="inspector-no-location-notice"
          >
            <MapPinOff className="size-3.5 shrink-0" />
            <span>No map coordinates recorded.</span>
          </div>
        )}

        <dl className="divide-y divide-border">
          <DefinitionRow label="State">
            {feature.isInstalled ? (
              <DeviceConnectivityBadge state={feature.connectivityState} size="xs" />
            ) : (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-muted text-muted-foreground border border-border">
                Not installed
              </span>
            )}
          </DefinitionRow>

          <DefinitionRow label="Last contact">
            <span className="font-mono text-sm text-foreground" title={freshness.absoluteMYT}>
              {freshness.relative}
            </span>
          </DefinitionRow>

          {feature.batteryPercent !== null && (
            <DefinitionRow label="Battery">
              <span className="font-mono text-sm tabular-nums">{feature.batteryPercent}%</span>
            </DefinitionRow>
          )}

          {feature.alias && (
            <DefinitionRow label="Alias">
              <span>{feature.alias}</span>
            </DefinitionRow>
          )}

          {(feature.manufacturer || feature.model) && (
            <DefinitionRow label="Model">
              <span className="truncate">
                {[feature.manufacturer, feature.model].filter(Boolean).join(' · ')}
              </span>
            </DefinitionRow>
          )}

          <DefinitionRow label="Serial">
            <span className="font-mono text-sm truncate">{feature.serial}</span>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => copyText(feature.serial, 'Serial')}
              aria-label="Copy serial"
              className="size-7 text-muted-foreground hover:text-foreground cursor-pointer shrink-0"
            >
              <Copy className="size-3.5" />
            </Button>
          </DefinitionRow>

          <DefinitionRow label="Site">
            <span className="truncate">{feature.site}</span>
          </DefinitionRow>

          {feature.installedPoleId && (
            <DefinitionRow label="Installed pole">
              <AssetReference
                assetId={feature.installedPoleId}
                fallback={
                  <button
                    type="button"
                    onClick={() => navigate(`/assets/poles/${encodeURIComponent(feature.installedPoleId!)}`)}
                    className="inline-flex items-center gap-1 font-mono text-sm font-medium text-primary hover:underline cursor-pointer"
                  >
                    <span>{feature.installedPoleId}</span>
                    <ChevronRight className="size-3.5" />
                  </button>
                }
              />
            </DefinitionRow>
          )}

          {renderCoordinatesRow(feature.coordinates, feature.hasLocation)}
        </dl>

        <div className="pt-3 pb-1 flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            onClick={() => navigate(feature.detailRoute)}
            className="h-8 px-3 text-xs font-semibold gap-1.5 cursor-pointer"
          >
            <span>Open device</span>
            <ChevronRight className="size-3.5" />
          </Button>

          {feature.isCamera && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => navigate(`/live/single/${encodeURIComponent(feature.code)}`)}
              className="h-8 px-3 text-xs gap-1.5 bg-card border-border cursor-pointer"
            >
              <Video className="size-3.5 text-primary" />
              <span>Watch live</span>
            </Button>
          )}
        </div>
      </div>
    );
  };

  const renderEventBody = () => {
    if (feature.kind !== 'event') return null;
    const absoluteTimeMYT = formatOverviewPopupMYT(feature.capturedAt);
    const relativeTime = formatOverviewRelativeMYT(feature.capturedAt);
    const deviceTarget = findFeatureByCode(feature.deviceId);

    return (
      <div className="space-y-3 py-1">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <PriorityBadge priority={feature.priority} size="sm" />
            <span className="text-xs text-muted-foreground">Latest event of device</span>
          </div>
          <h3 className="text-sm font-semibold text-foreground leading-5">{feature.title}</h3>
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Clock className="size-3.5 shrink-0" />
            <span>
              {absoluteTimeMYT} ({relativeTime})
            </span>
          </div>
        </div>

        <dl className="divide-y divide-border border-y border-border">
          <DefinitionRow label="Detection">
            <span className="truncate" title={feature.detection}>
              {feature.detection}
            </span>
          </DefinitionRow>
          <DefinitionRow label="Captured by">
            <button
              type="button"
              disabled={!deviceTarget}
              onClick={() => deviceTarget && onSelectRelatedFeature(deviceTarget.id)}
              className="font-mono text-sm font-semibold text-primary hover:underline truncate cursor-pointer disabled:text-foreground disabled:no-underline"
            >
              {feature.deviceId}
            </button>
          </DefinitionRow>
        </dl>

        {/* Shared EvidenceViewer (useEventEvidence store; Clip NOT auto-requested) */}
        <EvidenceViewer
          eventId={feature.code}
          snapshots={feature.snapshotUrl ? [feature.snapshotUrl] : ['/monkey-fiber.jpg']}
          capturedTimeMYT={absoluteTimeMYT}
          initialClipStatus="not_requested"
          deviceIsOnline={true}
          compact
          onOpenDetail={() => navigate(feature.detailRoute)}
        />

        <div>
          <Button
            size="sm"
            onClick={() => navigate(feature.detailRoute)}
            className="h-8 px-3 text-xs font-semibold gap-1.5 cursor-pointer"
          >
            <span>Open event</span>
            <ChevronRight className="size-3.5" />
          </Button>
        </div>
      </div>
    );
  };

  const renderActionsBar = () => {
    const canOpenInAssets =
      (feature.kind === 'asset' || feature.kind === 'cable') && Boolean(feature.detailRoute);

    return (
      <div className="px-4 py-2.5 border-t border-border bg-card flex items-center justify-between gap-1.5 shrink-0 flex-wrap">
        <div className="flex items-center gap-1.5">
          {feature.hasLocation && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => onFlyToFeature(feature)}
              className="h-8 px-2.5 text-xs gap-1.5 cursor-pointer"
              data-testid="inspector-fly-to-btn"
            >
              {feature.kind === 'cable' ? (
                <>
                  <Maximize2 className="size-3.5" />
                  <span>Zoom to cable</span>
                </>
              ) : (
                <>
                  <Crosshair className="size-3.5" />
                  <span>Fly to</span>
                </>
              )}
            </Button>
          )}

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleCopyFeatureLink}
            className="h-8 px-2.5 text-xs gap-1.5 text-muted-foreground hover:text-foreground cursor-pointer"
            data-testid="inspector-copy-link-btn"
          >
            <Link2 className="size-3.5" />
            <span>Copy link</span>
          </Button>
        </div>

        {(feature.kind === 'asset' || feature.kind === 'cable') && (
          <Tooltip>
            <TooltipTrigger
              render={
                <span className="inline-flex">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={!canOpenInAssets}
                    aria-describedby={!canOpenInAssets ? 'open-in-assets-disabled-desc' : undefined}
                    onClick={() => {
                      if (feature.detailRoute) navigate(feature.detailRoute);
                    }}
                    className="h-8 px-2 text-xs gap-1 text-foreground cursor-pointer disabled:cursor-not-allowed"
                    data-testid="inspector-open-in-assets-btn"
                  >
                    <span>Open in Assets</span>
                    <ChevronRight className="size-3.5" />
                  </Button>
                  {!canOpenInAssets && (
                    <span id="open-in-assets-disabled-desc" className="sr-only">
                      Not available yet
                    </span>
                  )}
                </span>
              }
            />
            {!canOpenInAssets && (
              <TooltipContent className="text-xs bg-popover text-popover-foreground border border-border">
                Not available yet
              </TooltipContent>
            )}
          </Tooltip>
        )}
      </div>
    );
  };

  const innerContent = (
    <div className="flex flex-col max-h-full min-h-0 bg-popover text-foreground">
      {/* Compact 48px Header (Section 5.3) */}
      <div
        className={`flex items-center justify-between gap-2 h-12 px-4 border-b border-border bg-card shrink-0 ${
          isSheetMode ? 'pr-10' : ''
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          {renderHeaderTypeIndicator()}
          <Tooltip>
            <TooltipTrigger
              render={
                <h2 className="font-mono text-sm font-semibold text-foreground leading-5 truncate">
                  {feature.code}
                </h2>
              }
            />
            <TooltipContent className="font-mono text-xs bg-popover text-popover-foreground border border-border">
              {feature.code}
            </TooltipContent>
          </Tooltip>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => copyText(feature.code, 'Code')}
            aria-label={`Copy ${feature.code}`}
            className="size-7 text-muted-foreground hover:text-foreground cursor-pointer shrink-0"
          >
            <Copy className="size-3.5" />
          </Button>
        </div>
        {!isSheetMode && (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={onClose}
            aria-label="Close inspector"
            className="size-7 text-muted-foreground hover:text-foreground cursor-pointer shrink-0"
          >
            <X className="size-4" />
          </Button>
        )}
      </div>

      {/* Content-sized scrollable body */}
      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-1">
        {feature.kind === 'asset' && renderPointAssetBody()}
        {/* Passive protection takes no tags yet */}
        {feature.kind === 'asset' && feature.assetType !== 'ROL' && tagsPreview && (
          <div className="py-3">
            <AssetTagsCard key={feature.id} assetId={feature.id} />
          </div>
        )}
        {feature.kind === 'cable' && renderCableBody()}
        {feature.kind === 'device' && renderDeviceBody()}
        {feature.kind === 'event' && renderEventBody()}
      </div>

      {/* Actions directly under body rows */}
      {renderActionsBar()}
    </div>
  );

  // Below 1280px / Tablet: right Sheet (Section 7)
  if (isSheetMode) {
    return (
      <Sheet open={Boolean(feature)} onOpenChange={(open) => !open && onClose()}>
        <SheetContent
          side="right"
          className="p-0 w-[360px] max-w-[92vw] bg-popover border-l border-border flex flex-col"
          data-testid="asset-map-inspector-sheet"
        >
          <SheetHeader className="sr-only">
            <SheetTitle>{feature.code} details</SheetTitle>
          </SheetHeader>
          {innerContent}
        </SheetContent>
      </Sheet>
    );
  }

  // Desktop: compact floating 360px card anchored top-right, sized strictly to its content (W5 & W11)
  return (
    <aside
      aria-label={`${feature.code} details`}
      style={{ zIndex: MAP_Z_INDEX.rightPanelsAndFloatingIcons }}
      className="pointer-events-auto absolute top-4 right-4 w-[360px] max-w-[calc(100vw-32px)] max-h-[calc(100%-32px)] rounded-xl border border-border bg-popover overflow-hidden flex flex-col"
      data-testid="asset-map-inspector"
    >
      {innerContent}
    </aside>
  );
};
