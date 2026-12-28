import type { ReactNode } from 'react';
import { ChevronUp } from 'lucide-react';

/** Title row of a floating Overview panel: title, optional count badge, optional extra and the collapse button. */
export function PanelHeader({ title, badge, badgeClass, children, onClose }: { title: string; badge?: string; badgeClass?: string; children?: ReactNode; onClose: () => void }) {
  return (
    <div className="flex h-11 shrink-0 items-center gap-2 px-3.5">
      <h2 className="text-sm font-semibold text-foreground">{title}</h2>
      {badge && <span className={`rounded-full px-1.5 font-mono text-xs font-bold tabular-nums ${badgeClass}`}>{badge}</span>}
      {children}
      <button type="button" onClick={onClose} aria-label={`Collapse ${title}`} className="ml-auto cursor-pointer rounded-md p-1 text-muted-foreground hover:text-foreground focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary">
        <ChevronUp className="size-4" />
      </button>
    </div>
  );
}
