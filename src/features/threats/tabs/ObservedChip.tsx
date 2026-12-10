import { Info } from 'lucide-react';
import { THREAT_MESSAGES } from '../config';

/** Marks an analysis page as observed data, with no forecast. */
export function ObservedChip() {
  return (
    <span className="inline-flex h-6 items-center gap-1 rounded-[6px] border border-border bg-muted px-2 text-xs font-medium text-muted-foreground">
      <Info className="size-3 shrink-0" strokeWidth={1.5} />
      {THREAT_MESSAGES.observedOnly.replace(/\.$/, '')}
    </span>
  );
}
