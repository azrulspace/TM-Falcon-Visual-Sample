/**
 * Single source of truth for Overview stacking order (bottom to top):
 * 1. Map canvas
 * 2. Map markers
 * 3. Marker hover tooltip (never overlaps toolbar, popup, or panels)
 * 4. Bottom-left toolbar and map legends
 * 5. Map controls popover (anchored above toolbar)
 * 6. Marker popup
 * 7. Right-side panels and floating icons
 * 8. Header, stats bar, and bottom time bar
 */
export const OVERVIEW_Z_INDEX = {
  map: 0,
  markers: 10,
  markerHoverTooltip: 15,
  toolbarAndLegend: 20,
  mapControlsPanel: 25,
  markerPopup: 30,
  rightPanelsAndFloatingIcons: 40,
  headerAndBars: 50,
} as const;

export type OverviewZIndexKey = keyof typeof OVERVIEW_Z_INDEX;
