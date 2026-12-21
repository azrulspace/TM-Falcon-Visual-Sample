import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { threatById } from './rules';
import { ThreatIcon } from './ThreatIcon';
import type { ThreatId } from './types';

/**
 * The threat a device, event or case belongs to (TFV 357). Links to the threat page unless
 * `link` is false (for example when the role may not open that threat).
 */
export function ThreatChip({ threatId, link = true, className }: { threatId: ThreatId; link?: boolean; className?: string }) {
  const threat = threatById(threatId);
  const body = (
    <>
      <ThreatIcon threatId={threatId} className="size-3 shrink-0" />
      <span className="truncate">{threat.name}</span>
    </>
  );
  const classes = cn('inline-flex h-6 max-w-full items-center gap-1.5 rounded-md border border-border bg-muted px-2 text-xs font-medium text-foreground', className);
  if (!link) return <span className={classes}>{body}</span>;
  return (
    <Link to={`/threats/${threatId}`} className={cn(classes, 'hover:border-primary hover:text-primary focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary')}>
      {body}
    </Link>
  );
}
