import type { ReactNode } from 'react';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';

/** A small on and off chip for multi-choice filters. */
export function ToggleChip({ pressed, onClick, children }: { pressed: boolean; onClick: () => void; children: ReactNode }) {
  const { isTablet } = useUiMode();
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-md border px-2.5 transition-colors focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary',
        isTablet ? 'h-11 text-sm' : 'h-7 text-xs',
        pressed ? 'border-ring bg-segment-active font-semibold text-foreground' : 'border-border bg-card text-muted-foreground hover:text-foreground',
      )}
    >
      {children}
    </button>
  );
}

/** A label above a control inside the filter popover. */
export function FieldGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-1.5">
      <span className="text-xs font-semibold text-foreground">{label}</span>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}
