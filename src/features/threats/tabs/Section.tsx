import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

/** Card section used by the threat tabs (AGENTS.md 8.2). */
export function Section({ title, icon: Icon, meta, children, className }: { title: string; icon: LucideIcon; meta?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section aria-label={title} className={`overflow-hidden rounded-xl border border-border bg-card shadow-xs ${className ?? ''}`}>
      <div className="flex min-h-12 items-center justify-between gap-2 border-b border-border px-4 py-2.5">
        <div className="flex items-center gap-1.5">
          <Icon className="size-4 text-primary" strokeWidth={1.5} />
          <h2 className="text-sm font-semibold text-foreground">{title}</h2>
        </div>
        {meta}
      </div>
      {children}
    </section>
  );
}
