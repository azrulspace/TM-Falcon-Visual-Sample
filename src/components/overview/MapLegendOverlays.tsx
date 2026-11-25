import React from 'react';
import { OVERVIEW_Z_INDEX } from './overviewLayers';

export interface MapLegendOverlaysProps {
  showRiskLegend: boolean;
  showCameraActivityLegend: boolean;
}

/**
 * Top-left map legend overlays (Section 6).
 * Each legend only appears while its corresponding layer is active on the toolbar.
 */
export const MapLegendOverlays: React.FC<MapLegendOverlaysProps> = ({
  showRiskLegend,
  showCameraActivityLegend,
}) => {
  if (!showRiskLegend && !showCameraActivityLegend) return null;

  return (
    <div
      style={{ zIndex: OVERVIEW_Z_INDEX.toolbarAndLegend }}
      className="pointer-events-none absolute top-3 left-3 flex flex-col items-start gap-2 select-none"
      data-testid="map-legend-overlays"
    >
      {/* 1. Risk Level Pill: Low, Medium, High (only when Risk layer active) */}
      {showRiskLegend && (
        <div
          className="pointer-events-auto inline-flex items-center gap-3 px-3 py-1.5 rounded-lg border border-border bg-popover/95 shadow-lg text-xs text-foreground"
          data-testid="risk-legend-pill"
        >
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-emerald-500/80 border border-emerald-400 shrink-0" />
            <span className="text-[11px] font-medium">Low</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-amber-500/80 border border-amber-400 shrink-0" />
            <span className="text-[11px] font-medium">Medium</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-rose-500/80 border border-rose-400 shrink-0" />
            <span className="text-[11px] font-medium">High</span>
          </span>
        </div>
      )}

      {/* 2. Camera Activity Card (only when Camera activity layer active) */}
      {showCameraActivityLegend && (
        <div
          className="pointer-events-auto w-[216px] p-2.5 rounded-xl border border-border bg-popover/95 shadow-lg space-y-1.5"
          data-testid="camera-activity-legend-card"
        >
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="font-semibold text-foreground">Camera activity</span>
            <span className="text-muted-foreground text-[10px]">Last 7 days</span>
          </div>

          <div
            className="h-2 w-full rounded-full"
            style={{
              background:
                'linear-gradient(90deg, rgba(168, 85, 247, 0.15) 0%, rgba(168, 85, 247, 0.6) 50%, rgba(217, 70, 239, 0.95) 100%)',
            }}
          />

          <div className="flex items-center justify-between text-[10px] text-muted-foreground">
            <span>Fewer events</span>
            <span>More events</span>
          </div>
        </div>
      )}
    </div>
  );
};
