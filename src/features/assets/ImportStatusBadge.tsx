import { Ban, CheckCircle2, XCircle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type { ImportStatus } from './types';

const STYLE: Record<ImportStatus, { className: string; icon: typeof Ban }> = {
  Completed: { className: 'border-status-online-border bg-status-online-tint text-status-online', icon: CheckCircle2 },
  Cancelled: { className: 'border-border bg-muted text-muted-foreground', icon: Ban },
  Failed: { className: 'border-destructive/40 bg-destructive/10 text-destructive', icon: XCircle },
};

export function ImportStatusBadge({ status }: { status: ImportStatus }) {
  const { className, icon: Icon } = STYLE[status];
  return (
    <Badge variant="outline" className={cn('gap-1 rounded-[6px]', className)}>
      <Icon className="size-3" aria-hidden="true" />
      {status}
    </Badge>
  );
}
