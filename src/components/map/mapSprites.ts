import {
  NEUTRAL_CLUSTER_COLORS,
  POINT_ASSET_META,
  type PointAssetCode,
} from './mapConfig';

export interface SpriteImageData {
  width: number;
  height: number;
  data: Uint8Array;
}

/**
 * Renders 2x Retina canvas sprites for point assets (RT, FDC, FDP, ROL)
 * with distinct glyphs so type is never carried by color alone.
 */
export function createPointAssetSprite(kind: PointAssetCode): SpriteImageData | null {
  if (typeof document === 'undefined') return null;
  const size = 48;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const meta = POINT_ASSET_META[kind];
  const cx = size / 2;
  const cy = size / 2;
  const r = 17;

  // Unified icon container anatomy for map markers (Section 5.2 & 5.6):
  // High-contrast obsidian base + low-opacity categorical tint + crisp hue border + glyph in type hue
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = '#161718';
  ctx.fill();

  ctx.save();
  ctx.globalAlpha = 0.24;
  ctx.fillStyle = meta.canvasColor;
  ctx.fill();
  ctx.restore();

  ctx.lineWidth = 2.5;
  ctx.strokeStyle = meta.canvasRingColor;
  ctx.stroke();

  // Type-distinct inner glyph in bright categorical hue
  ctx.strokeStyle = meta.canvasRingColor;
  ctx.fillStyle = meta.canvasRingColor;
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (kind === 'RT') {
    // Stacked terminal units
    ctx.beginPath();
    ctx.rect(cx - 6, cy - 6, 12, 5);
    ctx.rect(cx - 6, cy + 1, 12, 5);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx - 3, cy - 3.5, 1, 0, Math.PI * 2);
    ctx.arc(cx - 3, cy + 3.5, 1, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'FDC') {
    // Distribution cabinet doors
    ctx.beginPath();
    ctx.rect(cx - 6, cy - 7, 12, 14);
    ctx.moveTo(cx - 6, cy - 2);
    ctx.lineTo(cx + 6, cy - 2);
    ctx.moveTo(cx, cy - 2);
    ctx.lineTo(cx, cy + 7);
    ctx.stroke();
  } else if (kind === 'FDP') {
    // Distribution node / diamond
    ctx.beginPath();
    ctx.moveTo(cx, cy - 7);
    ctx.lineTo(cx + 7, cy);
    ctx.lineTo(cx, cy + 7);
    ctx.lineTo(cx - 7, cy);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // ROL: Roller wheel drum glyph (distinct double-ring cylinder)
    ctx.beginPath();
    ctx.arc(cx, cy, 6.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  const imgData = ctx.getImageData(0, 0, size, size);
  return { width: size, height: size, data: new Uint8Array(imgData.data.buffer) };
}

export type DeviceSpriteState = 'online' | 'stale' | 'offline' | 'not_installed';

/**
 * Renders 2x Retina device marker sprites using system status colors AND distinct
 * non-color cues (ring style: solid / dashed / double-broken / dotted + status mark).
 */
export function createDeviceStatusSprite(state: DeviceSpriteState): SpriteImageData | null {
  if (typeof document === 'undefined') return null;
  const size = 56;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const cx = size / 2;
  const cy = size / 2;
  const r = 17;

  const fillMap: Record<DeviceSpriteState, string> = {
    online: '#16a34a',
    stale: '#64748b',
    offline: '#dc2626',
    not_installed: '#23252a',
  };

  // Outer state ring (non-color differentiator: solid / dashed / double / dotted)
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r + 5, 0, Math.PI * 2);
  ctx.lineWidth = 2.5;
  if (state === 'online') {
    ctx.strokeStyle = 'rgba(34, 197, 94, 0.85)';
  } else if (state === 'stale') {
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.95)';
  } else if (state === 'offline') {
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.95)';
  } else {
    ctx.setLineDash([2, 4]);
    ctx.strokeStyle = 'rgba(208, 214, 224, 0.75)';
  }
  ctx.stroke();
  ctx.restore();

  // Inner circle
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = fillMap[state];
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();

  // 'D' label matching staging
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 18px Inter, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('D', cx, cy + 1);

  // Small non-color state glyph badge at bottom-right
  const bx = cx + 12;
  const by = cy + 12;
  ctx.beginPath();
  ctx.arc(bx, by, 6.5, 0, Math.PI * 2);
  ctx.fillStyle = '#0f1011';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  if (state === 'online') {
    // Checkmark
    ctx.beginPath();
    ctx.moveTo(bx - 3, by);
    ctx.lineTo(bx - 0.5, by + 2.5);
    ctx.lineTo(bx + 3.5, by - 2.5);
    ctx.stroke();
  } else if (state === 'stale') {
    // Clock hands
    ctx.beginPath();
    ctx.moveTo(bx, by - 3);
    ctx.lineTo(bx, by);
    ctx.lineTo(bx + 2.5, by + 1.5);
    ctx.stroke();
  } else if (state === 'offline') {
    // Cross X
    ctx.beginPath();
    ctx.moveTo(bx - 2.5, by - 2.5);
    ctx.lineTo(bx + 2.5, by + 2.5);
    ctx.moveTo(bx + 2.5, by - 2.5);
    ctx.lineTo(bx - 2.5, by + 2.5);
    ctx.stroke();
  } else {
    // Minus bar (Not installed)
    ctx.beginPath();
    ctx.moveTo(bx - 3, by);
    ctx.lineTo(bx + 3, by);
    ctx.stroke();
  }

  const imgData = ctx.getImageData(0, 0, size, size);
  return { width: size, height: size, data: new Uint8Array(imgData.data.buffer) };
}

export type EventSpriteSeverity = 'critical' | 'high' | 'medium' | 'low';

/**
 * Renders 2x Retina event marker sprites matching Overview severity tokens.
 */
export function createEventSeveritySprite(severity: EventSpriteSeverity): SpriteImageData | null {
  if (typeof document === 'undefined') return null;
  const size = 52;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const cx = size / 2;
  const cy = size / 2;
  const r = 16;

  const colorMap: Record<EventSpriteSeverity, string> = {
    critical: '#ef4444',
    high: '#f97316',
    medium: '#f5b301',
    low: '#2f6fed',
  };

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = colorMap[severity];
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 18px Inter, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('!', cx, cy + 1);

  const imgData = ctx.getImageData(0, 0, size, size);
  return { width: size, height: size, data: new Uint8Array(imgData.data.buffer) };
}

/**
 * Renders a 2x Retina neutral cluster circle badge with count text directly onto a canvas
 * sprite so cluster counts never depend on an external vector `glyphs` PBF server.
 */
export function createClusterBadgeSprite(
  countLabel: string,
  theme: 'dark' | 'light' = 'dark'
): SpriteImageData | null {
  if (typeof document === 'undefined') return null;
  const digits = countLabel.length;
  const radius = digits >= 3 ? 21 : digits === 2 ? 19 : 17;
  const size = 56;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const cx = size / 2;
  const cy = size / 2;
  const isDark = theme === 'dark';

  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = isDark ? NEUTRAL_CLUSTER_COLORS.fillDark : NEUTRAL_CLUSTER_COLORS.fillLight;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = isDark ? NEUTRAL_CLUSTER_COLORS.strokeDark : NEUTRAL_CLUSTER_COLORS.strokeLight;
  ctx.stroke();

  ctx.fillStyle = isDark ? NEUTRAL_CLUSTER_COLORS.textDark : NEUTRAL_CLUSTER_COLORS.textLight;
  ctx.font = '700 22px Inter, -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(countLabel, cx, cy + 1);

  const imgData = ctx.getImageData(0, 0, size, size);
  return { width: size, height: size, data: new Uint8Array(imgData.data.buffer) };
}

/**
 * Registers all Asset Maps sprites onto a Mapbox / MapLibre map instance.
 */
export function registerAssetMapSprites(map: any) {
  if (!map) return;

  (['RT', 'FDC', 'FDP', 'ROL'] as PointAssetCode[]).forEach((code) => {
    const id = POINT_ASSET_META[code].spriteId;
    if (!map.hasImage(id)) {
      const img = createPointAssetSprite(code);
      if (img) map.addImage(id, img, { pixelRatio: 2 });
    }
  });

  (['online', 'stale', 'offline', 'not_installed'] as DeviceSpriteState[]).forEach((state) => {
    const id = `device-sprite-${state}`;
    if (!map.hasImage(id)) {
      const img = createDeviceStatusSprite(state);
      if (img) map.addImage(id, img, { pixelRatio: 2 });
    }
  });

  (['critical', 'high', 'medium', 'low'] as EventSpriteSeverity[]).forEach((sev) => {
    const id = `event-sprite-${sev}`;
    if (!map.hasImage(id)) {
      const img = createEventSeveritySprite(sev);
      if (img) map.addImage(id, img, { pixelRatio: 2 });
    }
  });
}
