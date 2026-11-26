import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  X,
  Copy,
  Crosshair,
  Link2,
  ArrowRight,
  MapPinOff,
  Cable,
  Cpu,
  Video,
  Clock,
  Battery,
  AlertTriangle,
  Maximize2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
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
import { renderPointAssetGlyph } from './AssetMapLayersPopover';
import { useUiMode } from '@/hooks/useUiMode';
import { useToast } from '@/contexts/ToastContext';
import { formatCoordinates } from '@/lib/geo';
import { formatOverviewPopupMYT, formatOverviewRelativeMYT } from '@/lib/dateTime';
import { getLastContactFreshness } from '@/data/deviceSelectors';
import type { AssetMapFeature } from '@/data/assetMapData';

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
 * Docked right ~400px inspector panel (or right Sheet on tablet) for Asset Maps.
 * Covers Point Assets, Cables, Devices, and Latest Events with truthful disabled
 * states, zero duplicated Code/Name rows, and shared EvidenceViewer / state helpers.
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
  const { resolvedMode } = useUiMode();
  const isTablet = resolvedMode === 'tablet';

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

  // Header badge & icon
  const renderHeaderBadge = () => {
    if (feature.kind === 'asset') {
      const meta = POINT_ASSET_META[feature.assetType];
      return (
        <span
          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs font-semibold border shrink-0 ${meta.badgeClass}`}
        >
          {renderPointAssetGlyph(feature.assetType, 'size-3')}
          <span>{meta.code}</span>
        </span>
      );
    }
    if (feature.kind === 'cable') {
      const meta = CABLE_TYPE_META[feature.cableType];
      return (
        <span
          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs font-semibold border shrink-0 ${meta.badgeClass}`}
        >
          <Cable className="size-3 shrink-0" />
          <span>{meta.code}</span>
        </span>
      );
    }
    if (feature.kind === 'device') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs font-semibold border bg-primary/15 text-primary border-primary/30 shrink-0">
          <Cpu className="size-3 shrink-0" />
          <span>Device</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs font-semibold border bg-amber-500/15 text-amber-400 border-amber-500/30 shrink-0">
        <AlertTriangle className="size-3 shrink-0" />
        <span>Event</span>
      </span>
    );
  };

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
      <div className="space-y-4">
        {!feature.hasLocation && (
          <div
            className="flex items-start gap-2.5 p-3 rounded-lg bg-muted border border-border text-xs text-muted-foreground"
            data-testid="inspector-no-location-notice"
          >
            <MapPinOff className="size-4 text-muted-foreground shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="font-medium text-foreground">No location</p>
              <p>This record does not have map coordinates yet. Map actions are unavailable.</p>
            </div>
          </div>
        )}

        <dl className="space-y-3 text-xs">
          {showDistinctName && (
            <div className="space-y-1">
              <dt className="text-muted-foreground">Name</dt>
              <dd className="text-sm font-medium text-foreground">{feature.name}</dd>
            </div>
          )}

          <div className="space-y-1">
            <dt className="text-muted-foreground">Category</dt>
            <dd className="text-foreground font-medium">{meta.categoryLabel}</dd>
          </div>

          <div className="space-y-1">
            <dt className="text-muted-foreground">Feature state</dt>
            <dd>
              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium bg-muted text-foreground border border-border">
                {feature.featureState}
              </span>
            </dd>
          </div>

          <div className="space-y-1">
            <dt className="text-muted-foreground">Site</dt>
            <dd className="text-foreground font-medium">{feature.site}</dd>
          </div>

          <div className="space-y-1">
            <dt className="text-muted-foreground">Coordinates</dt>
            {feature.hasLocation && feature.coordinates ? (
              <dd className="flex items-center justify-between gap-2 p-2 rounded-md bg-muted border border-border">
                <span className="font-mono text-foreground tabular-nums">
                  {formatCoordinates(feature.coordinates)}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() =>
                    copyText(formatCoordinates(feature.coordinates!), 'Coordinates')
                  }
                  aria-label="Copy coordinates"
                  className="h-6 w-6 text-muted-foreground hover:text-foreground cursor-pointer shrink-0"
                >
                  <Copy className="size-3.5" />
                </Button>
              </dd>
            ) : (
              <dd className="text-muted-foreground">No location</dd>
            )}
          </div>
        </dl>

        {hasRelations && (
          <>
            <Separator />
            <div className="space-y-2.5 text-xs">
              <h3 className="text-xs font-semibold text-foreground">Relations</h3>

              {feature.parentCableCode && (
                <div className="space-y-1">
                  <span className="text-muted-foreground block">Parent cable</span>
                  <button
                    type="button"
                    onClick={() => {
                      if (parentCable) onSelectRelatedFeature(parentCable.id);
                    }}
                    disabled={!parentCable}
                    className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border border-border bg-card hover:bg-muted text-left transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <Cable className="size-3.5 text-muted-foreground shrink-0" />
                      <span className="font-mono font-medium text-foreground truncate">
                        {feature.parentCableType
                          ? `${feature.parentCableType} · ${feature.parentCableCode}`
                          : feature.parentCableCode}
                      </span>
                    </span>
                    {parentCable && (
                      <ArrowRight className="size-3.5 text-muted-foreground shrink-0" />
                    )}
                  </button>
                </div>
              )}

              {connectedCables.length > 0 && (
                <div className="space-y-1">
                  <span className="text-muted-foreground block">Connected cables</span>
                  <div className="space-y-1">
                    {connectedCables.map((code) => {
                      const target = findFeatureByCode(code);
                      return (
                        <button
                          key={code}
                          type="button"
                          onClick={() => target && onSelectRelatedFeature(target.id)}
                          disabled={!target}
                          className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border border-border bg-card hover:bg-muted text-left transition-colors cursor-pointer disabled:opacity-60"
                        >
                          <span className="font-mono text-foreground truncate">{code}</span>
                          {target && (
                            <ArrowRight className="size-3.5 text-muted-foreground shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {linkedDevices.length > 0 && (
                <div className="space-y-1">
                  <span className="text-muted-foreground block">Linked devices</span>
                  <div className="space-y-1">
                    {linkedDevices.map((devId) => {
                      const target = findFeatureByCode(devId);
                      return (
                        <button
                          key={devId}
                          type="button"
                          onClick={() => target && onSelectRelatedFeature(target.id)}
                          disabled={!target}
                          className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border border-border bg-card hover:bg-muted text-left transition-colors cursor-pointer disabled:opacity-60"
                        >
                          <span className="inline-flex items-center gap-2 min-w-0">
                            <Cpu className="size-3.5 text-primary shrink-0" />
                            <span className="font-mono text-foreground truncate">{devId}</span>
                          </span>
                          {target && (
                            <ArrowRight className="size-3.5 text-muted-foreground shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </>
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
      <div className="space-y-4">
        <dl className="space-y-3 text-xs">
          {showDistinctName && (
            <div className="space-y-1">
              <dt className="text-muted-foreground">Name</dt>
              <dd className="text-sm font-medium text-foreground">{feature.name}</dd>
            </div>
          )}

          <div className="space-y-1">
            <dt className="text-muted-foreground">Cable type</dt>
            <dd className="text-foreground font-medium">{meta.categoryLabel}</dd>
          </div>

          <div className="space-y-1">
            <dt className="text-muted-foreground">Feature state</dt>
            <dd>
              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium bg-muted text-foreground border border-border">
                {feature.featureState}
              </span>
            </dd>
          </div>

          <div className="space-y-1">
            <dt className="text-muted-foreground">Site</dt>
            <dd className="text-foreground font-medium">{feature.site}</dd>
          </div>

          {typeof feature.lengthMeters === 'number' && (
            <div className="space-y-1">
              <dt className="text-muted-foreground">Length</dt>
              <dd className="font-mono text-foreground tabular-nums">
                {formatLength(feature.lengthMeters)}
              </dd>
            </div>
          )}
        </dl>

        {hasEndpoints && (
          <>
            <Separator />
            <div className="space-y-2 text-xs">
              <h3 className="text-xs font-semibold text-foreground">Endpoints</h3>
              <div className="grid grid-cols-2 gap-2">
                {feature.fromCode && (
                  <button
                    type="button"
                    disabled={!fromTarget}
                    onClick={() => fromTarget && onSelectRelatedFeature(fromTarget.id)}
                    className="p-2.5 rounded-lg border border-border bg-card hover:bg-muted text-left transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-default"
                  >
                    <span className="text-xs text-muted-foreground block">From</span>
                    <span className="font-mono font-semibold text-foreground truncate block mt-0.5">
                      {feature.fromCode}
                    </span>
                  </button>
                )}
                {feature.toCode && (
                  <button
                    type="button"
                    disabled={!toTarget}
                    onClick={() => toTarget && onSelectRelatedFeature(toTarget.id)}
                    className="p-2.5 rounded-lg border border-border bg-card hover:bg-muted text-left transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-default"
                  >
                    <span className="text-xs text-muted-foreground block">To</span>
                    <span className="font-mono font-semibold text-foreground truncate block mt-0.5">
                      {feature.toCode}
                    </span>
                  </button>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    );
  };

  const renderDeviceBody = () => {
    if (feature.kind !== 'device') return null;
    const freshness = getLastContactFreshness(feature.lastContactAt, feature.connectivityState);

    return (
      <div className="space-y-4">
        <div className="flex items-center gap-2 flex-wrap">
          {feature.isInstalled ? (
            <DeviceConnectivityBadge state={feature.connectivityState} size="sm" />
          ) : (
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-muted text-muted-foreground border border-border">
              Not installed
            </span>
          )}
          {feature.deviceType && (
            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium bg-muted text-foreground border border-border">
              {feature.deviceType}
            </span>
          )}
        </div>

        {!feature.hasLocation && (
          <div
            className="flex items-start gap-2.5 p-3 rounded-lg bg-muted border border-border text-xs text-muted-foreground"
            data-testid="inspector-no-location-notice"
          >
            <MapPinOff className="size-4 text-muted-foreground shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="font-medium text-foreground">No location</p>
              <p>This device has no map coordinates yet.</p>
            </div>
          </div>
        )}

        {/* Current health card matching Overview DevicePopupContent structure */}
        <div className="p-3 rounded-lg bg-card border border-border space-y-2.5 text-xs">
          <span className="text-xs font-semibold text-foreground block">Current health</span>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-0.5">
              <span className="text-muted-foreground flex items-center gap-1">
                <Clock className="size-3 shrink-0" />
                Last contact
              </span>
              <span className="font-mono text-foreground block" title={freshness.absoluteMYT}>
                {freshness.relative}
              </span>
              {freshness.absoluteMYT !== 'Not recorded' && freshness.absoluteMYT !== '—' && (
                <span className="text-xs text-muted-foreground block">{freshness.absoluteMYT}</span>
              )}
            </div>
            <div className="space-y-0.5">
              <span className="text-muted-foreground flex items-center gap-1">
                <Battery className="size-3 shrink-0" />
                Battery
              </span>
              <span className="font-mono text-foreground block tabular-nums">
                {feature.batteryPercent !== null ? `${feature.batteryPercent}%` : '—'}
              </span>
            </div>
          </div>
        </div>

        <dl className="space-y-3 text-xs">
          {feature.alias && (
            <div className="space-y-1">
              <dt className="text-muted-foreground">Alias</dt>
              <dd className="text-foreground font-medium">{feature.alias}</dd>
            </div>
          )}

          {(feature.manufacturer || feature.model) && (
            <div className="space-y-1">
              <dt className="text-muted-foreground">Model</dt>
              <dd className="text-foreground font-medium">
                {[feature.manufacturer, feature.model].filter(Boolean).join(' · ')}
              </dd>
            </div>
          )}

          <div className="space-y-1">
            <dt className="text-muted-foreground">Serial</dt>
            <dd className="flex items-center justify-between gap-2 p-2 rounded-md bg-muted border border-border">
              <span className="font-mono text-foreground truncate">{feature.serial}</span>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => copyText(feature.serial, 'Serial')}
                aria-label="Copy serial"
                className="h-6 w-6 text-muted-foreground hover:text-foreground cursor-pointer shrink-0"
              >
                <Copy className="size-3.5" />
              </Button>
            </dd>
          </div>

          <div className="space-y-1">
            <dt className="text-muted-foreground">Site</dt>
            <dd className="text-foreground font-medium">{feature.site}</dd>
          </div>

          {feature.installedPoleId && (
            <div className="space-y-1">
              <dt className="text-muted-foreground">Installed pole</dt>
              <dd>
                <button
                  type="button"
                  onClick={() =>
                    navigate(`/assets/poles/${encodeURIComponent(feature.installedPoleId!)}`)
                  }
                  className="inline-flex items-center gap-1.5 font-mono font-medium text-primary hover:underline cursor-pointer"
                >
                  <span>{feature.installedPoleId}</span>
                  <ArrowRight className="size-3" />
                </button>
              </dd>
            </div>
          )}

          <div className="space-y-1">
            <dt className="text-muted-foreground">Coordinates</dt>
            {feature.hasLocation && feature.coordinates ? (
              <dd className="flex items-center justify-between gap-2 p-2 rounded-md bg-muted border border-border">
                <span className="font-mono text-foreground tabular-nums">
                  {formatCoordinates(feature.coordinates)}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() =>
                    copyText(formatCoordinates(feature.coordinates!), 'Coordinates')
                  }
                  aria-label="Copy coordinates"
                  className="h-6 w-6 text-muted-foreground hover:text-foreground cursor-pointer shrink-0"
                >
                  <Copy className="size-3.5" />
                </Button>
              </dd>
            ) : (
              <dd className="text-muted-foreground">No location</dd>
            )}
          </div>
        </dl>

        <Separator />

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            onClick={() => navigate(feature.detailRoute)}
            className="h-8 px-3 text-xs font-semibold gap-1.5 cursor-pointer"
          >
            <span>Open device</span>
            <ArrowRight className="size-3.5" />
          </Button>

          {feature.isCamera && (
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                navigate(`/live/single/${encodeURIComponent(feature.code)}`)
              }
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
      <div className="space-y-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 flex-wrap">
            <PriorityBadge priority={feature.priority} size="sm" />
            <span className="text-xs text-muted-foreground">Latest event of device</span>
          </div>
          <h3 className="text-sm font-semibold text-foreground leading-snug">{feature.title}</h3>
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Clock className="size-3.5 shrink-0" />
            <span>
              {absoluteTimeMYT} ({relativeTime})
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 p-3 rounded-lg bg-card border border-border text-xs">
          <div className="space-y-0.5 min-w-0">
            <span className="text-muted-foreground block">Detection</span>
            <span className="font-medium text-foreground truncate block" title={feature.detection}>
              {feature.detection}
            </span>
          </div>
          <div className="space-y-0.5 min-w-0">
            <span className="text-muted-foreground block">Captured by</span>
            <button
              type="button"
              disabled={!deviceTarget}
              onClick={() => deviceTarget && onSelectRelatedFeature(deviceTarget.id)}
              className="font-mono font-semibold text-primary hover:underline truncate block cursor-pointer disabled:text-foreground disabled:no-underline"
            >
              {feature.deviceId}
            </button>
          </div>
        </div>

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

        <div className="pt-1">
          <Button
            size="sm"
            onClick={() => navigate(feature.detailRoute)}
            className="h-8 px-3 text-xs font-semibold gap-1.5 cursor-pointer"
          >
            <span>Open event</span>
            <ArrowRight className="size-3.5" />
          </Button>
        </div>
      </div>
    );
  };

  const renderFooter = () => {
    const canOpenInAssets =
      (feature.kind === 'asset' || feature.kind === 'cable') && Boolean(feature.detailRoute);

    return (
      <div className="px-4 py-3 border-t border-border bg-card flex items-center justify-between gap-2 shrink-0 flex-wrap">
        <div className="flex items-center gap-2">
          {feature.hasLocation && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onFlyToFeature(feature)}
              className="h-8 px-2.5 text-xs gap-1.5 bg-popover border-border cursor-pointer"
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
            variant="outline"
            size="sm"
            onClick={handleCopyFeatureLink}
            className="h-8 px-2.5 text-xs gap-1.5 bg-popover border-border cursor-pointer"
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
                    variant="outline"
                    size="sm"
                    disabled={!canOpenInAssets}
                    onClick={() => {
                      if (feature.detailRoute) navigate(feature.detailRoute);
                    }}
                    className="h-8 px-2.5 text-xs gap-1.5 bg-popover border-border cursor-pointer disabled:cursor-not-allowed"
                    data-testid="inspector-open-in-assets-btn"
                  >
                    <span>Open in Assets</span>
                    <ArrowRight className="size-3.5" />
                  </Button>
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
    <div className="flex flex-col h-full min-h-0 bg-popover text-foreground">
      {/* Header */}
      <div
        className={`flex items-center justify-between gap-2 px-4 py-3 border-b border-border bg-card shrink-0 ${
          isTablet ? 'pr-10' : ''
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          {renderHeaderBadge()}
          <h2
            className="font-mono text-sm font-semibold text-foreground truncate"
            title={feature.code}
          >
            {feature.code}
          </h2>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => copyText(feature.code, 'Code')}
            aria-label={`Copy ${feature.code}`}
            className="h-7 w-7 text-muted-foreground hover:text-foreground cursor-pointer shrink-0"
          >
            <Copy className="size-3.5" />
          </Button>
        </div>
        {!isTablet && (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={onClose}
            aria-label="Close inspector"
            className="h-7 w-7 text-muted-foreground hover:text-foreground cursor-pointer shrink-0"
          >
            <X className="size-4" />
          </Button>
        )}
      </div>

      {/* Scrollable body */}
      <div className="flex-1 min-h-0 overflow-y-auto p-4">
        {feature.kind === 'asset' && renderPointAssetBody()}
        {feature.kind === 'cable' && renderCableBody()}
        {feature.kind === 'device' && renderDeviceBody()}
        {feature.kind === 'event' && renderEventBody()}
      </div>

      {/* Footer */}
      {renderFooter()}
    </div>
  );

  // Tablet landscape & portrait: right Sheet
  if (isTablet) {
    return (
      <Sheet open={Boolean(feature)} onOpenChange={(open) => !open && onClose()}>
        <SheetContent
          side="right"
          className="p-0 w-[400px] max-w-[92vw] bg-popover border-l border-border flex flex-col"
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

  // Desktop: docked right ~400px panel
  return (
    <aside
      aria-label={`${feature.code} details`}
      style={{ zIndex: MAP_Z_INDEX.rightPanelsAndFloatingIcons }}
      className="pointer-events-auto absolute top-3 right-3 bottom-3 w-[400px] max-w-[calc(100vw-24px)] rounded-xl border border-border bg-popover overflow-hidden flex flex-col"
      data-testid="asset-map-inspector"
    >
      {innerContent}
    </aside>
  );
};
