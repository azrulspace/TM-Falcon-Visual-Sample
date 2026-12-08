import type { ReactNode } from 'react';
import { Inbox, Lock, type LucideIcon } from 'lucide-react';

/** Empty state of a threat tab (AC 11), or a locked tab when `locked` is set. */
export function ThreatEmptyState({ title, message, action, locked = false, icon }: { title: string; message: string; action?: ReactNode; locked?: boolean; icon?: LucideIcon }) {
  const Icon = locked ? Lock : (icon ?? Inbox);
  return (
    <div role={locked ? 'alert' : 'status'} className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border bg-card px-4 py-12 text-center">
      <div className="flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <Icon className="size-5" strokeWidth={1.5} />
      </div>
      <div className="flex max-w-md flex-col gap-1">
        <h3 className="text-sm font-semibold text-foreground">{title}</h3>
        <p className="text-xs text-muted-foreground">{message}</p>
      </div>
      {action}
    </div>
  );
}
