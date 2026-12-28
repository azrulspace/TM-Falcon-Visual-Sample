import { useEffect, useRef, useState } from 'react';
import { computePopupPlacement, POPUP_HEIGHT_SHARE } from '@/lib/popupPlacement';

interface Size {
  width: number;
  height: number;
}

/**
 * Place of a map popup inside the safe area of the Overview map: clear of the stats bar, the bottom
 * left toolbar and an open right panel. `content` is what the popup shows; the popup is measured
 * again when it changes. Without an anchor the popup is centred.
 */
export function usePopupPlacement(content: unknown, anchor: { x: number; y: number } | null, containerSize: Size, panelOpen: boolean) {
  const popupRef = useRef<HTMLDivElement>(null);
  const [measured, setMeasured] = useState<Size>({ width: 376, height: 360 });

  // Measure the rendered popup, so flip and shift are exact.
  useEffect(() => {
    const el = popupRef.current;
    if (!el || !content) return;
    const measure = () => {
      // The layout size: the popup is drawn smaller while it opens.
      const { offsetWidth: width, offsetHeight: height } = el;
      if (width > 0 && height > 0) {
        setMeasured((prev) => (Math.abs(prev.width - width) > 2 || Math.abs(prev.height - height) > 2 ? { width, height } : prev));
      }
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [content]);

  // Bottom: the toolbar. Right: the open panel (352 px) or the zoom controls.
  const insets = { top: 12, bottom: 68, left: 12, right: panelOpen ? 416 : 64 };
  // At most 65% of the map, so the marker it points at stays in view below it.
  const maxHeight = Math.max(220, Math.min(600, containerSize.height * POPUP_HEIGHT_SHARE));
  const placement = computePopupPlacement({
    marker: anchor ?? { x: -1, y: -1 },
    popupSize: { width: Math.min(measured.width, Math.max(280, containerSize.width - insets.left - insets.right)), height: Math.min(measured.height, maxHeight) },
    containerSize,
    insets,
  });
  return { popupRef, placement, maxHeight };
}
