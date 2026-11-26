import React from 'react';
import { X, Check, Clock, XCircle, Minus } from 'lucide-react';
import {
  CABLE_TYPE_META,
  POINT_ASSET_META,
  type CableTypeCode,
  type PointAssetCode,
} from '@/components/map/mapConfig';
import { renderPointAssetGlyph } from './AssetMapLayersPopover';

export interface AssetMapLegendContentProps {
  eventsLayerEnabled: boolean;
  onClose?: () => void;
  showHeader?: boolean;
}

/**
 * Scrollable Legend content for Asset Maps (Section 10).
 * Uses canonical system device states (Online, Stale, Offline, Not installed)
 * because deviceSelectors.ts treats missing contact separately from Stale.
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
          <div className="space-y-1.5">
            {assetCodes.map((code) => {
              const meta = POINT_ASSET_META[code];
              return (
                <div key={code} className="flex items-center gap-2.5">
                  <span
                    className={`size-5 rounded-full flex items-center justify-center shrink-0 ${meta.dotClass}`}
                  >
                    {renderPointAssetGlyph(code, 'size-3')}
                  </span>
                  <span className="font-mono text-xs font-semibold text-foreground">{code}</span>
                  <span className="text-xs text-muted-foreground truncate">{meta.fullName}</span>
                </div>
              );
            })}
            <div className="flex items-center gap-2.5 pt-1">
              <span className="size-5 rounded-full border-2 border-border-strong bg-popover text-foreground font-mono text-xs font-bold flex items-center justify-center shrink-0">
                5
              </span>
              <span className="text-xs text-muted-foreground">Cluster (click to zoom in)</span>
            </div>
          </div>
        </section>

        {/* 2. Cables */}
        <section className="space-y-2 border-t border-border pt-3" aria-label="Cable symbols">
          <span className="text-xs font-semibold text-muted-foreground block">Cables</span>
          <div className="space-y-1.5">
            {cableCodes.map((code) => {
              const meta = CABLE_TYPE_META[code];
              return (
                <div key={code} className="flex items-center gap-2.5">
                  <span className={`w-5 h-0.5 rounded-full shrink-0 ${meta.swatchClass}`} />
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
          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5">
              <span className="size-5 rounded-full bg-emerald-600 text-white border-2 border-emerald-400 font-sans text-xs font-bold flex items-center justify-center shrink-0">
                D
              </span>
              <Check className="size-3 text-emerald-500 shrink-0" />
              <span className="text-xs text-foreground">Online</span>
            </div>

            <div className="flex items-center gap-2.5">
              <span className="size-5 rounded-full bg-slate-500 text-white border-2 border-dashed border-slate-300 font-sans text-xs font-bold flex items-center justify-center shrink-0">
                D
              </span>
              <Clock className="size-3 text-muted-foreground shrink-0" />
              <span className="text-xs text-foreground">Stale</span>
            </div>

            <div className="flex items-center gap-2.5">
              <span className="size-5 rounded-full bg-destructive text-destructive-foreground border-2 border-dotted border-rose-300 font-sans text-xs font-bold flex items-center justify-center shrink-0">
                D
              </span>
              <XCircle className="size-3 text-destructive shrink-0" />
              <span className="text-xs text-foreground">Offline</span>
            </div>

            <div className="flex items-center gap-2.5">
              <span className="size-5 rounded-full bg-muted text-foreground border-2 border-dotted border-border-strong font-sans text-xs font-bold flex items-center justify-center shrink-0">
                D
              </span>
              <Minus className="size-3 text-muted-foreground shrink-0" />
              <span className="text-xs text-foreground">Not installed</span>
            </div>
          </div>
        </section>

        {/* 4. Events severity (ONLY shown when Events layer is active per Section 10.2) */}
        {eventsLayerEnabled && (
          <section className="space-y-2 border-t border-border pt-3" aria-label="Event severities">
            <span className="text-xs font-semibold text-muted-foreground block">
              Events (latest per device)
            </span>
            <div className="grid grid-cols-2 gap-2">
              <div className="flex items-center gap-2">
                <span className="size-4 rounded-full bg-destructive text-destructive-foreground text-xs font-bold flex items-center justify-center shrink-0">
                  !
                </span>
                <span className="text-xs text-foreground">Critical</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="size-4 rounded-full bg-orange-500 text-white text-xs font-bold flex items-center justify-center shrink-0">
                  !
                </span>
                <span className="text-xs text-foreground">High</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="size-4 rounded-full bg-amber-500 text-white text-xs font-bold flex items-center justify-center shrink-0">
                  !
                </span>
                <span className="text-xs text-foreground">Medium</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="size-4 rounded-full bg-primary text-primary-foreground text-xs font-bold flex items-center justify-center shrink-0">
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
