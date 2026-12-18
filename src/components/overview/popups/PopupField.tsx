import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** A label above its value, the shape of every field in a map popup. */
export function PopupField({ label, children, className }: { label: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cn('min-w-0 space-y-1', className)}>
      <dt className="flex items-center gap-1.5 text-muted-foreground">{label}</dt>
      <dd className="break-words font-medium text-foreground">{children}</dd>
    </div>
  );
}
