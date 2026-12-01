import { PriorityBadge } from '@/components/common/PriorityBadge';
import { Badge } from '@/components/ui/badge';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { formatAbsoluteMYT } from '@/lib/dateTime';
import { cn } from '@/lib/utils';
import type { FalconEvent } from '@/data/events';
import { aiLevelOf, effectivePriority } from '@/data/eventSelectors';
import { aiLabel, levelText, showsAiBeside } from './rules';

/**
 * The risk level of an event wherever it shows (TFV 342 FR 8): the acknowledged level, with the
 * AI level beside it when they differ, for example "Low (AI: High)". A tooltip tells who set it,
 * when and why.
 */
export function EventRiskLevel({ event, size = 'sm', className }: { event: Pick<FalconEvent, 'priority' | 'aiRated' | 'riskAck'>; size?: 'sm' | 'default'; className?: string }) {
  const ai = aiLevelOf(event as FalconEvent);
  const level = effectivePriority(event as FalconEvent);
  const ack = event.riskAck;
  const beside = showsAiBeside(ai, ack);
  const body = (
    <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap', className)} aria-label={`Risk level ${levelText(ai, ack)}`}>
      {level ? (
        <PriorityBadge priority={level} size={size} />
      ) : (
        <Badge variant="outline" className="rounded-[6px] text-muted-foreground">
          Not rated
        </Badge>
      )}
      {beside && <span className="text-xs text-muted-foreground">({aiLabel(ai)})</span>}
    </span>
  );
  if (!ack) return body;
  return (
    <Tooltip>
      <TooltipTrigger render={<span className="inline-flex" tabIndex={0} />}>{body}</TooltipTrigger>
      <TooltipContent className="max-w-72 text-xs">
        Set at acknowledge by {ack.by}, {formatAbsoluteMYT(ack.at)}.{ack.reason ? ` Reason: ${ack.reason}` : ''}
      </TooltipContent>
    </Tooltip>
  );
}
