import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type { TagLifecycle } from './types';

/**
 * Tag status using the existing status vocabulary (section 3.11).
 * Green is reserved for Online, so Active is neutral. Inactive is muted.
 * Pending uses the warning token. Tombstones are muted with strike through text (history only).
 */
export function TagStatusBadge({ status, className }: { status: TagLifecycle; className?: string }) {
  const styles: Record<TagLifecycle, string> = {
    Active: 'text-foreground',
    Inactive: 'text-muted-foreground',
    Pending: 'border-status-warning-border bg-status-warning-tint text-status-warning',
    Merged: 'text-muted-foreground line-through',
    Deleted: 'text-muted-foreground line-through',
  };
  return (
    <Badge variant="outline" className={cn('rounded-full', styles[status], className)}>
      {status}
    </Badge>
  );
}
