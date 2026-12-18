import React from 'react';
import { OVERVIEW_Z_INDEX } from './overviewLayers';

/** Steps of the activity scale, from fewer to more events. */
const SCALE = ['opacity-15', 'opacity-30', 'opacity-50', 'opacity-70', 'opacity-100'];

/** Legend of the Camera activity layer, shown while the layer is on. */
export const MapLegendOverlays: React.FC<{ showCameraActivityLegend: boolean }> = ({ showCameraActivityLegend }) => {
  if (!showCameraActivityLegend) return null;
  return (
    <div
      style={{ zIndex: OVERVIEW_Z_INDEX.toolbarAndLegend }}
      className="pointer-events-auto absolute left-3 top-3 w-56 select-none space-y-1.5 rounded-xl border border-border bg-popover p-3 text-xs"
      data-testid="camera-activity-legend-card"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold text-foreground">Camera activity</span>
        <span className="text-muted-foreground">Last 7 days</span>
      </div>
      <div className="flex h-2 overflow-hidden rounded-full" aria-hidden="true">
        {SCALE.map((step) => (
          <span key={step} className={`flex-1 bg-category-purple ${step}`} />
        ))}
      </div>
      <div className="flex items-center justify-between text-muted-foreground">
        <span>Fewer events</span>
        <span>More events</span>
      </div>
    </div>
  );
};
