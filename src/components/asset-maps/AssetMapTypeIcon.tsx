import React, { createElement } from 'react';
import {
  Server,
  HardDrive,
  Disc,
  CircleDot,
  Cable,
  Cpu,
  AlertTriangle,
} from 'lucide-react';
import {
  CABLE_TYPE_META,
  POINT_ASSET_META,
  type CableTypeCode,
  type PointAssetCode,
} from '@/components/map/mapConfig';

export type AssetMapIconKind = PointAssetCode | CableTypeCode | 'CABLES' | 'DEVICES' | 'EVENT';

export function renderPointAssetGlyph(code: PointAssetCode, sizeClass = 'size-3.5') {
  const chosen = POINT_ASSET_META[code].icon;
  if (chosen) return createElement(chosen, { className: sizeClass });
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
 * Single unified 24x24px icon container anatomy across list rows, group headers,
 * Layers popover, Legend, and Inspector header (Section 5.2 / W6):
 * - 24x24px circle (`size-6 rounded-full border`)
 * - Low-opacity categorical hue fill + 1px higher-opacity border + 14px (`size-3.5`) glyph
 * - Zero status colors (green/red/amber/grey) or severity colors on asset/cable/device groups
 */
export const AssetMapTypeIcon: React.FC<{
  kind: AssetMapIconKind;
  className?: string;
}> = ({ kind, className = '' }) => {
  if (kind === 'RT' || kind === 'FDC' || kind === 'FDP' || kind === 'ROL') {
    const meta = POINT_ASSET_META[kind];
    return (
      <span
        className={`size-6 rounded-full border flex items-center justify-center shrink-0 ${meta.badgeClass} ${className}`}
        aria-hidden="true"
      >
        {renderPointAssetGlyph(kind, 'size-3.5')}
      </span>
    );
  }

  if (kind === 'FCBL' || kind === 'FDCBL' || kind === 'JNT' || kind === 'TRUNK') {
    const meta = CABLE_TYPE_META[kind];
    return (
      <span
        className={`size-6 rounded-full border flex items-center justify-center shrink-0 ${meta.badgeClass} ${className}`}
        aria-hidden="true"
      >
        {createElement(meta.icon ?? Cable, { className: 'size-3.5 shrink-0' })}
      </span>
    );
  }

  if (kind === 'CABLES') {
    return (
      <span
        className={`size-6 rounded-full border border-border bg-muted text-foreground flex items-center justify-center shrink-0 ${className}`}
        aria-hidden="true"
      >
        <Cable className="size-3.5 shrink-0" />
      </span>
    );
  }

  if (kind === 'DEVICES') {
    return (
      <span
        className={`size-6 rounded-full border border-border bg-muted text-foreground flex items-center justify-center shrink-0 ${className}`}
        aria-hidden="true"
      >
        <Cpu className="size-3.5 shrink-0" />
      </span>
    );
  }

  return (
    <span
      className={`size-6 rounded-full border border-primary/45 bg-primary/15 text-primary flex items-center justify-center shrink-0 ${className}`}
      aria-hidden="true"
    >
      <AlertTriangle className="size-3.5 shrink-0" />
    </span>
  );
};
