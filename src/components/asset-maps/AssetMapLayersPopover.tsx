import React from 'react';
import {
  Server,
  HardDrive,
  Disc,
  CircleDot,
  Cpu,
  Radio,
  Shield,
  X,
} from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip';
import {
  CABLE_TYPE_META,
  POINT_ASSET_META,
  type CableTypeCode,
  type PointAssetCode,
} from '@/components/map/mapConfig';
import type {
  AssetMapLayerState,
  FeatureCountsSummary,
} from '@/data/assetMapSelectors';

export interface AssetMapLayersContentProps {
  layers: AssetMapLayerState;
  layerCounts: FeatureCountsSummary['layerCounts'];
  highlightedLayerKey?: keyof AssetMapLayerState | null;
  hiddenLayerKeys?: Array<keyof AssetMapLayerState>;
  onToggleLayer: (key: keyof AssetMapLayerState) => void;
  onSetGroupLayers: (group: 'data' | 'assets' | 'cables', visible: boolean) => void;
  onClose?: () => void;
  showHeader?: boolean;
}

export function renderPointAssetGlyph(code: PointAssetCode, sizeClass = 'size-3') {
  switch (code) {
    case 'RT':
      return <Server className={sizeClass} />;
    case 'FDC':
      return <HardDrive className={sizeClass} />;
    case 'FDP':
      return <Disc className={sizeClass} />;
    case 'ROL':
      return <CircleDot className={sizeClass} />;
  }
}

/**
 * Shared Layers panel body rendered inside an upward popover (desktop/tablet landscape)
 * or bottom Sheet (tablet portrait). Strictly adheres to Section 8 rules.
 */
export const AssetMapLayersContent: React.FC<AssetMapLayersContentProps> = ({
  layers,
  layerCounts,
  highlightedLayerKey = null,
  hiddenLayerKeys = [],
  onToggleLayer,
  onSetGroupLayers,
  onClose,
  showHeader = true,
}) => {
  const hiddenSet = new Set(hiddenLayerKeys);
  const dataRows: Array<{
    key: 'passiveProtection' | 'devices' | 'events';
    label: string;
    helper?: string;
    tooltip: string;
    count: number;
    icon: React.ReactNode;
  }> = [
    {
      key: 'passiveProtection',
      label: 'Passive protection',
      tooltip: 'Passive network infrastructure (assets, rollers and cables)',
      count: layerCounts.passiveProtection,
      icon: <Shield className="size-3.5 text-muted-foreground shrink-0" />,
    },
    {
      key: 'devices',
      label: 'Devices',
      tooltip: 'Installed field telemetry devices',
      count: layerCounts.devices,
      icon: <Cpu className="size-3.5 text-muted-foreground shrink-0" />,
    },
    {
      key: 'events',
      label: 'Events',
      helper: 'Latest event of each device, any age',
      tooltip: 'Latest event of each device, whatever its age',
      count: layerCounts.events,
      icon: <Radio className="size-3.5 text-muted-foreground shrink-0" />,
    },
  ];

  const assetCodes: PointAssetCode[] = ['RT', 'FDC', 'FDP', 'ROL'];
  const cableCodes: CableTypeCode[] = ['FCBL', 'FDCBL', 'JNT', 'TRUNK'];

  return (
    <div className="flex flex-col min-h-0 max-h-full text-xs text-foreground">
      {showHeader && (
        <div className="flex items-center justify-between h-10 px-3.5 border-b border-border bg-card shrink-0">
          <span className="text-xs font-semibold text-foreground">Layers</span>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-md text-muted-foreground hover:text-foreground cursor-pointer"
              aria-label="Close layers"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>
      )}

      <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-4 bg-popover">
        {/* Group 1: Data layers */}
        <section className="space-y-2" aria-label="Data layers">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-muted-foreground">Data layers</span>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onSetGroupLayers('data', true)}
                className="h-6 px-1.5 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
              >
                Show all
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onSetGroupLayers('data', false)}
                className="h-6 px-1.5 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
              >
                Hide all
              </Button>
            </div>
          </div>

          <div className="space-y-2">
            {dataRows.map((row) => {
              const isEmpty = row.count === 0;
              const isHighlighted = highlightedLayerKey === row.key;
              const isHidingFeatures = hiddenSet.has(row.key);
              const content = (
                <label
                  className={`flex items-start justify-between gap-2 rounded-md px-1.5 py-1 transition-colors ${
                    isHighlighted ? 'ring-1 ring-primary bg-muted' : ''
                  } ${
                    isEmpty
                      ? 'opacity-50 cursor-not-allowed'
                      : 'cursor-pointer hover:bg-muted'
                  }`}
                >
                  <span className="flex items-start gap-2.5 min-w-0">
                    <Checkbox
                      checked={layers[row.key]}
                      disabled={isEmpty}
                      onCheckedChange={() => onToggleLayer(row.key)}
                      className="mt-0.5"
                      aria-label={row.label}
                    />
                    <span className="mt-0.5">{row.icon}</span>
                    <span className="flex flex-col min-w-0">
                      <span className="text-xs font-medium text-foreground leading-snug">
                        {row.label}
                      </span>
                      {row.helper && (
                        <span className="text-xs text-muted-foreground leading-snug">
                          {row.helper}
                        </span>
                      )}
                    </span>
                  </span>
                  <span className="flex items-center gap-1.5 shrink-0 mt-0.5">
                    {isHidingFeatures && (
                      <span className="px-1.5 py-0.5 rounded bg-muted border border-border text-xs text-muted-foreground">
                        Hidden
                      </span>
                    )}
                    <span className="font-mono text-xs text-muted-foreground tabular-nums">
                      {row.count}
                    </span>
                  </span>
                </label>
              );

              return (
                <Tooltip key={row.key}>
                  <TooltipTrigger render={<div>{content}</div>} />
                  <TooltipContent side="right" className="text-xs">
                    {isEmpty ? 'No features' : row.tooltip}
                  </TooltipContent>
                </Tooltip>
              );
            })}
          </div>
        </section>

        {/* Group 2: Assets */}
        <section className="space-y-2 border-t border-border pt-3" aria-label="Assets layers">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-muted-foreground">Assets</span>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onSetGroupLayers('assets', true)}
                className="h-6 px-1.5 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
              >
                Show all
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onSetGroupLayers('assets', false)}
                className="h-6 px-1.5 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
              >
                Hide all
              </Button>
            </div>
          </div>

          <div className="space-y-1.5">
            {assetCodes.map((code) => {
              const meta = POINT_ASSET_META[code];
              const count = layerCounts[code];
              const isEmpty = count === 0;
              const isChecked = layers.passiveProtection && layers[code];
              const isHighlighted = highlightedLayerKey === code;
              const isHidingFeatures = hiddenSet.has(code);

              return (
                <Tooltip key={code}>
                  <TooltipTrigger
                    render={
                      <label
                        className={`flex items-center justify-between gap-2 rounded-md px-1.5 py-1 transition-colors ${
                          isHighlighted ? 'ring-1 ring-primary bg-muted' : ''
                        } ${
                          isEmpty
                            ? 'opacity-50 cursor-not-allowed'
                            : 'cursor-pointer hover:bg-muted'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <Checkbox
                            checked={isChecked}
                            disabled={isEmpty}
                            onCheckedChange={() => onToggleLayer(code)}
                            aria-label={`${code} ${meta.fullName}`}
                          />
                          <span
                            className={`size-5 rounded-full flex items-center justify-center shrink-0 ${meta.dotClass}`}
                          >
                            {renderPointAssetGlyph(code, 'size-3')}
                          </span>
                          <span className="font-mono text-xs font-medium text-foreground">
                            {code}
                          </span>
                        </span>
                        <span className="flex items-center gap-1.5 shrink-0">
                          {isHidingFeatures && (
                            <span className="px-1.5 py-0.5 rounded bg-muted border border-border text-xs text-muted-foreground">
                              Hidden
                            </span>
                          )}
                          <span className="font-mono text-xs text-muted-foreground tabular-nums">
                            {count}
                          </span>
                        </span>
                      </label>
                    }
                  />
                  <TooltipContent side="right" className="text-xs">
                    {isEmpty ? 'No features' : meta.categoryLabel}
                  </TooltipContent>
                </Tooltip>
              );
            })}
          </div>
        </section>

        {/* Group 3: Cables */}
        <section className="space-y-2 border-t border-border pt-3" aria-label="Cables layers">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-muted-foreground">Cables</span>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onSetGroupLayers('cables', true)}
                className="h-6 px-1.5 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
              >
                Show all
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onSetGroupLayers('cables', false)}
                className="h-6 px-1.5 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
              >
                Hide all
              </Button>
            </div>
          </div>

          <div className="space-y-1.5">
            {cableCodes.map((code) => {
              const meta = CABLE_TYPE_META[code];
              const count = layerCounts[code];
              const isEmpty = count === 0;
              const isChecked = layers.passiveProtection && layers[code];
              const isHighlighted = highlightedLayerKey === code;
              const isHidingFeatures = hiddenSet.has(code);

              return (
                <Tooltip key={code}>
                  <TooltipTrigger
                    render={
                      <label
                        className={`flex items-center justify-between gap-2 rounded-md px-1.5 py-1 transition-colors ${
                          isHighlighted ? 'ring-1 ring-primary bg-muted' : ''
                        } ${
                          isEmpty
                            ? 'opacity-50 cursor-not-allowed'
                            : 'cursor-pointer hover:bg-muted'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <Checkbox
                            checked={isChecked}
                            disabled={isEmpty}
                            onCheckedChange={() => onToggleLayer(code)}
                            aria-label={`${code} ${meta.fullName}`}
                          />
                          <span
                            className={`w-5 h-0.5 rounded-full shrink-0 ${meta.swatchClass}`}
                            style={
                              meta.dashArray
                                ? {
                                    backgroundImage:
                                      'repeating-linear-gradient(90deg, currentColor 0 4px, transparent 4px 7px)',
                                  }
                                : undefined
                            }
                          />
                          <span className="font-mono text-xs font-medium text-foreground">
                            {code}
                          </span>
                        </span>
                        <span className="flex items-center gap-1.5 shrink-0">
                          {isHidingFeatures && (
                            <span className="px-1.5 py-0.5 rounded bg-muted border border-border text-xs text-muted-foreground">
                              Hidden
                            </span>
                          )}
                          <span className="font-mono text-xs text-muted-foreground tabular-nums">
                            {count}
                          </span>
                        </span>
                      </label>
                    }
                  />
                  <TooltipContent side="right" className="text-xs">
                    {isEmpty ? 'No features' : meta.categoryLabel}
                  </TooltipContent>
                </Tooltip>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
