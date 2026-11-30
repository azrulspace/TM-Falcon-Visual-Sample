import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

/** Honesty chip for pages that write prototype data. Without a local adapter it says so. */
export function PrototypeNotice({ available, className }: { available: boolean; className?: string }) {
  return (
    <Badge variant="outline" className={cn('rounded-full text-muted-foreground', className)}>
      {available ? 'Prototype: saved in this browser' : 'Not available yet'}
    </Badge>
  );
}
