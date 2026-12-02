import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

/**
 * Honesty chip for pages that write prototype data. The "Prototype: saved in this browser" label
 * is no longer shown (it clutters every page); without a local adapter the chip still says
 * "Not available yet", so a missing backend stays truthful.
 */
export function PrototypeNotice({ available, className }: { available: boolean; className?: string }) {
  if (available) return null;
  return (
    <Badge variant="outline" className={cn('rounded-full text-muted-foreground', className)}>
      Not available yet
    </Badge>
  );
}
