import React from 'react';
import { X, Check, Clock, XCircle, Minus } from 'lucide-react';
import {
  CABLE_TYPE_META,
  POINT_ASSET_META,
  type CableTypeCode,
  type PointAssetCode,
} from '@/components/map/mapConfig';
import { AssetMapTypeIcon } from './AssetMapTypeIcon';

export interface AssetMapLegendContentProps {
  eventsLayerEnabled: boolean;
  onClose?: () => void;
  showHeader?: boolean;
}

/**
 * Scrollable Legend content for Asset Maps (Section 5.5 & W15).
 * Mirrors the exact 24px AssetMapTypeIcon containers used in the list, Layers popover,
 * inspector header, and map markers, plus canonical system device states.
 */
export const AssetMapLegendContent: React.FC<AssetMapLegendContentProps> = ({
  eventsLayerEnabled,
  onClose,
  showHeader = true,
}) => {
  const assetCodes: PointAssetCode[] = ['RT', 'FDC', 'FDP', 'ROL'];
  const cableCodes: CableTypeCode[] = ['FCBL', 'FDCBL', 'JNT', 'TRUNK'];

  return (
    <div className="flex flex-col min-h-0 max-h-full text-xs text-foreground">
      {showHeader && (
        <div className="flex items-center justify-between h-10 px-3.5 border-b border-border bg-card shrink-0">
          <span className="text-xs font-semibold text-foreground">Legend</span>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-md text-muted-foreground hover:text-foreground cursor-pointer"
              aria-label="Close legend"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>
      )}

      <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-4 bg-popover">
        {/* 1. Assets */}
        <section className="space-y-2" aria-label="Asset symbols">
          <span className="text-xs font-semibold text-muted-foreground block">Assets</span>
          <div className="space-y-2">
            {assetCodes.map((code) => {
              const meta = POINT_ASSET_META[code];
              return (
                <div key={code} className="flex items-center gap-2.5">
                  <AssetMapTypeIcon kind={code} />
                  <span className="font-mono text-xs font-semibold text-foreground">{code}</span>
                  <span className="text-xs text-muted-foreground truncate">{meta.fullName}</span>
                </div>
              );
            })}
            <div className="flex items-center gap-2.5 pt-0.5">
              <span className="size-6 rounded-full border-2 border-border-strong bg-popover text-foreground font-mono text-xs font-bold flex items-center justify-center shrink-0">
                5
              </span>
              <span className="text-xs text-muted-foreground">Cluster (click to zoom in)</span>
            </div>
          </div>
        </section>

        {/* 2. Cables */}
        <section className="space-y-2 border-t border-border pt-3" aria-label="Cable symbols">
          <span className="text-xs font-semibold text-muted-foreground block">Cables</span>
          <div className="space-y-2">
            {cableCodes.map((code) => {
              const meta = CABLE_TYPE_META[code];
              const dash = code === 'FDCBL' ? 'border-dashed' : code === 'JNT' ? 'border-dotted' : 'border-solid';
              // The category colour once the register has set it, the symbol default before that.
              const colour = meta.lineClass ?? (code === 'FDCBL' ? 'border-pink-500' : code === 'JNT' ? 'border-violet-500' : code === 'FCBL' ? 'border-teal-500' : 'border-slate-400');
              const lineStyle = `border-t-2 ${dash} ${colour}`;

              return (
                <div key={code} className="flex items-center gap-2.5">
                  <AssetMapTypeIcon kind={code} />
                  <span className={`w-5 shrink-0 ${lineStyle}`} aria-hidden="true" />
                  <span className="font-mono text-xs font-semibold text-foreground">{code}</span>
                  <span className="text-xs text-muted-foreground truncate">{meta.fullName}</span>
                </div>
              );
            })}
          </div>
        </section>

        {/* 3. Devices (canonical state helper vocabulary with non-color ring + glyph cues) */}
        <section className="space-y-2 border-t border-border pt-3" aria-label="Device states">
          <span className="text-xs font-semibold text-muted-foreground block">Devices</span>
          <div className="space-y-2">
            <div className="flex items-center gap-2.5">
              <span className="size-6 rounded-full bg-emerald-600 text-white border-2 border-emerald-400 font-sans text-xs font-bold flex items-center justify-center shrink-0">
                D
              </span>
              <Check className="size-3.5 text-emerald-500 shrink-0" />
              <span className="text-xs text-foreground">Online</span>
            </div>

            <div className="flex items-center gap-2.5">
              <span className="size-6 rounded-full bg-slate-500 text-white border-2 border-dashed border-slate-300 font-sans text-xs font-bold flex items-center justify-center shrink-0">
                D
              </span>
              <Clock className="size-3.5 text-muted-foreground shrink-0" />
              <span className="text-xs text-foreground">Stale</span>
            </div>

            <div className="flex items-center gap-2.5">
              <span className="size-6 rounded-full bg-destructive text-destructive-foreground border-2 border-dotted border-rose-300 font-sans text-xs font-bold flex items-center justify-center shrink-0">
                D
              </span>
              <XCircle className="size-3.5 text-destructive shrink-0" />
              <span className="text-xs text-foreground">Offline</span>
            </div>

            <div className="flex items-center gap-2.5">
              <span className="size-6 rounded-full bg-muted text-foreground border-2 border-dotted border-border-strong font-sans text-xs font-bold flex items-center justify-center shrink-0">
                D
              </span>
              <Minus className="size-3.5 text-muted-foreground shrink-0" />
              <span className="text-xs text-foreground">Not installed</span>
            </div>
          </div>
        </section>

        {/* 4. Events severity (ONLY shown when Events layer is active) */}
        {eventsLayerEnabled && (
          <section className="space-y-2 border-t border-border pt-3" aria-label="Event severities">
            <span className="text-xs font-semibold text-muted-foreground block">
              Events (latest per device)
            </span>
            <div className="grid grid-cols-2 gap-2">
              <div className="flex items-center gap-2">
                <span className="size-5 rounded-full bg-destructive text-destructive-foreground text-xs font-bold flex items-center justify-center shrink-0">
                  !
                </span>
                <span className="text-xs text-foreground">Critical</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="size-5 rounded-full bg-orange-500 text-white text-xs font-bold flex items-center justify-center shrink-0">
                  !
                </span>
                <span className="text-xs text-foreground">High</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="size-5 rounded-full bg-amber-500 text-white text-xs font-bold flex items-center justify-center shrink-0">
                  !
                </span>
                <span className="text-xs text-foreground">Medium</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="size-5 rounded-full bg-primary text-primary-foreground text-xs font-bold flex items-center justify-center shrink-0">
                  !
                </span>
                <span className="text-xs text-foreground">Low</span>
              </div>
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
