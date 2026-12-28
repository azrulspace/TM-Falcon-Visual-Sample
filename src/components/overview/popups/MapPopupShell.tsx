import React, { useRef, useEffect, useState } from 'react';
import { X, MapPinOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useUiMode } from '@/hooks/useUiMode';
import type { PlacementSide } from '@/lib/popupPlacement';
import { OVERVIEW_Z_INDEX } from '@/components/overview/overviewLayers';

export interface MapPopupShellProps {
  side: PlacementSide;
  tailOffset?: number;
  typeChip: string;
  typeColor?: 'blue' | 'purple' | 'amber' | 'emerald';
  id: string;
  /** The id is a name or a sentence, not a code, so it is not shown in the code font. */
  plainId?: boolean;
  badge?: React.ReactNode;
  title?: string;
  /** A line under the id in the header. */
  subtitle?: string;
  unlocated?: boolean;
  maxHeight?: number;
  onClose: () => void;
  children: React.ReactNode;
  footerActions?: React.ReactNode;
  style?: React.CSSProperties;
  className?: string;
  isDrawer?: boolean;
  popupRef?: React.RefObject<HTMLDivElement | null>;
}

export const MapPopupShell: React.FC<MapPopupShellProps> = ({
  side,
  tailOffset = 180,
  typeChip,
  typeColor = 'blue',
  id,
  plainId = false,
  badge,
  title,
  subtitle,
  unlocated = false,
  maxHeight,
  onClose,
  children,
  footerActions,
  style,
  className = '',
  isDrawer: propIsDrawer,
  popupRef,
}) => {
  const { resolvedMode, orientation, viewportWidth } = useUiMode();
  const isTablet = resolvedMode === 'tablet';
  const isTabletPortrait = isTablet && orientation === 'portrait';
  const isTabletLandscape = isTablet && orientation === 'landscape';
  const isDrawer = propIsDrawer ?? (isTabletPortrait || viewportWidth < 640);

  const bodyRef = useRef<HTMLDivElement>(null);
  const ownRef = useRef<HTMLDivElement>(null);
  const shellRef = popupRef ?? ownRef;
  // The keyboard starts in the popup and goes back to where it was.
  useEffect(() => {
    const before = document.activeElement;
    const shell = shellRef.current;
    shell?.focus({ preventScroll: true });
    return () => {
      if (before instanceof HTMLElement && before.isConnected && (document.activeElement === document.body || shell?.contains(document.activeElement))) before.focus({ preventScroll: true });
    };
  }, [shellRef]);
  const [hasScrollTop, setHasScrollTop] = useState(false);
  const [hasScrollBottom, setHasScrollBottom] = useState(false);

  // Detect overflow at both top and bottom edges of scrollable body (Section 2.2)
  useEffect(() => {
    const el = bodyRef.current;
    if (!el) return;
    const checkScroll = () => {
      setHasScrollTop(el.scrollTop > 4);
      setHasScrollBottom(el.scrollHeight - el.scrollTop - el.clientHeight > 4);
    };
    checkScroll();
    const ro = new ResizeObserver(checkScroll);
    ro.observe(el);
    el.addEventListener('scroll', checkScroll, { passive: true });
    window.addEventListener('resize', checkScroll);
    return () => {
      ro.disconnect();
      el.removeEventListener('scroll', checkScroll);
      window.removeEventListener('resize', checkScroll);
    };
  }, [children, maxHeight]);

  // Trap Escape key for the popup
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // A dialog or menu opened from the popup closes first, on its own.
      const layer = e.target instanceof Element ? e.target.closest('[role="dialog"], [role="menu"], [role="listbox"]') : null;
      if (e.key === 'Escape' && (!layer || layer === shellRef.current)) {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [onClose, shellRef]);

  const chipColorClass =
    typeColor === 'purple'
      ? 'bg-purple-500/15 text-purple-400 border-purple-500/30'
      : typeColor === 'amber'
      ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
      : typeColor === 'emerald'
      ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
      : 'bg-primary/15 text-primary border-primary/30';

  if (isDrawer) {
    return (
      <div
        ref={shellRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="false"
        aria-label={`${typeChip} ${id} details`}
        style={{ zIndex: OVERVIEW_Z_INDEX.markerPopup }}
        className={`outline-hidden pointer-events-auto fixed bottom-0 left-0 right-0 max-h-[52vh] flex flex-col rounded-t-2xl border-t border-border bg-popover shadow-2xl text-foreground select-none overflow-hidden animate-in slide-in-from-bottom duration-200 ${className}`}
      >
        <div className="w-12 h-1.5 rounded-full bg-muted-foreground/30 mx-auto my-2.5 shrink-0" />

        {unlocated && (
          <div className="bg-amber-500/15 dark:bg-amber-500/10 border-b border-amber-500/30 px-3.5 py-1.5 flex items-center gap-2 text-xs text-amber-500 font-medium shrink-0">
            <MapPinOff className="size-3.5 shrink-0" />
            <span>This record has no map location</span>
          </div>
        )}

        {/* Fixed Header */}
        <div className="flex items-center justify-between min-h-[44px] py-2 px-4 border-b border-border bg-card shrink-0 z-10">
          <div className="min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className={`px-2 py-0.5 rounded text-[11px] font-semibold border font-sans ${chipColorClass}`}>
              {typeChip}
            </span>
            <span className={`${plainId ? '' : 'font-mono '}text-sm font-bold text-foreground truncate`}>{id}</span>
            {badge}
          </div>
          {subtitle && <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{subtitle}</p>}
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground size-9 rounded-md cursor-pointer shrink-0"
            aria-label="Close details"
          >
            <X className="size-5" />
          </Button>
        </div>

        {/* Scrollable Body */}
        <div className="relative flex-1 min-h-0 flex flex-col">
          {hasScrollTop && (
            <div className="pointer-events-none absolute top-0 left-0 right-0 h-4 bg-gradient-to-b from-black/25 to-transparent z-10" />
          )}
          <div
            ref={bodyRef}
            className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3.5 text-xs font-sans bg-popover"
          >
            {title && (
              <div className="space-y-0.5 pb-0.5">
                <h3 className="text-sm font-bold text-foreground leading-snug">{title}</h3>
              </div>
            )}
            {children}
          </div>
          {hasScrollBottom && (
            <div className="pointer-events-none absolute bottom-0 left-0 right-0 h-5 bg-gradient-to-t from-black/30 to-transparent z-10" />
          )}
        </div>

        {/* Fixed Footer */}
        {footerActions && (
          <div className="p-3.5 border-t border-border bg-card flex items-center justify-between gap-3 shrink-0 z-10">
            {footerActions}
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      ref={shellRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="false"
      aria-label={`${typeChip} ${id} details`}
      style={{
        zIndex: OVERVIEW_Z_INDEX.markerPopup,
        maxHeight: maxHeight ? `${maxHeight}px` : '70vh',
        ...style,
      }}
      className={`outline-hidden pointer-events-auto absolute ${
        isTabletLandscape ? 'w-[340px]' : 'w-[340px] sm:w-[376px]'
      } max-w-[calc(100vw-32px)] flex flex-col text-foreground select-none animate-in fade-in-50 zoom-in-95 duration-150 ${className}`}
      data-testid="map-popup-shell"
    >
      {/* Visual Caret / Tail pointing directly to marker (never clipped by inner overflow) */}
      {side === 'top' && !unlocated && (
        <div
          style={{ left: `${tailOffset}px` }}
          className="absolute -bottom-[7px] -translate-x-1/2 w-3.5 h-3.5 rotate-45 border-r border-b border-border bg-card pointer-events-none z-20"
        />
      )}
      {side === 'bottom' && !unlocated && (
        <div
          style={{ left: `${tailOffset}px` }}
          className="absolute -top-[7px] -translate-x-1/2 w-3.5 h-3.5 rotate-45 border-l border-t border-border bg-card pointer-events-none z-20"
        />
      )}

      {/* Inner clipped card */}
      <div className="flex flex-col flex-1 min-h-0 max-h-full rounded-xl border border-border bg-popover shadow-2xl overflow-hidden">
        {/* Unlocated Notice Banner */}
        {unlocated && (
          <div className="bg-amber-500/15 dark:bg-amber-500/10 border-b border-amber-500/30 px-3.5 py-1.5 flex items-center gap-2 text-xs text-amber-500 font-medium shrink-0">
            <MapPinOff className="size-3.5 shrink-0" />
            <span>This record has no map location</span>
          </div>
        )}

        {/* 1. Fixed Header (never scrolls) */}
        <div className="flex items-center justify-between min-h-[44px] py-2 px-3.5 border-b border-border bg-card shrink-0 z-10">
          <div className="min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`px-2 py-0.5 rounded text-[11px] font-semibold border font-sans shrink-0 ${chipColorClass}`}
            >
              {typeChip}
            </span>
            <span className={`${plainId ? '' : 'font-mono '}text-sm font-bold text-foreground truncate`}>{id}</span>
            {badge}
          </div>
          {subtitle && <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{subtitle}</p>}
          </div>

          <Button
            variant="ghost"
            size="icon-sm"
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground h-7 w-7 rounded-md cursor-pointer shrink-0"
            aria-label="Close details"
          >
            <X className="size-4" />
          </Button>
        </div>

        {/* 2. Scrollable Body with subtle top & bottom overflow shadows */}
        <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden">
          {hasScrollTop && (
            <div className="pointer-events-none absolute top-0 left-0 right-0 h-4 bg-gradient-to-b from-black/30 to-transparent z-10" />
          )}
          <div
            ref={bodyRef}
            className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-3 text-xs font-sans bg-popover"
            data-testid="map-popup-body"
          >
            {title && (
              <div className="space-y-0.5 pb-0.5">
                <h3 className="text-sm font-bold text-foreground leading-snug">{title}</h3>
              </div>
            )}
            {children}
          </div>
          {hasScrollBottom && (
            <div className="pointer-events-none absolute bottom-0 left-0 right-0 h-5 bg-gradient-to-t from-black/35 to-transparent z-10" />
          )}
        </div>

        {/* 3. Fixed Footer (never scrolls, always reachable) */}
        {footerActions && (
          <div
            className="px-3.5 py-2.5 border-t border-border bg-card flex items-center justify-between gap-2 shrink-0 z-10"
            data-testid="map-popup-footer"
          >
            {footerActions}
          </div>
        )}
      </div>
    </div>
  );
};
