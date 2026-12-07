import { PriorityBadge } from '@/components/common/PriorityBadge';
import { Badge } from '@/components/ui/badge';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { formatAbsoluteMYT } from '@/lib/dateTime';
import { cn, EMPTY_VALUE } from '@/lib/utils';
import type { FalconEvent } from '@/data/events';
import { aiLevelOf, effectivePriority } from '@/data/eventSelectors';
import { aiLabel, levelText, showsAiBeside } from './rules';

type RiskEvent = Pick<FalconEvent, 'priority' | 'aiRated' | 'riskAck' | 'riskLevel' | 'ai'> & Partial<Pick<FalconEvent, 'origin'>>;

/**
 * The risk level of an event wherever it shows (TFV 342 FR 8): the acknowledged level, with the
 * AI level beside it when they differ, for example "Low (AI: High)". A tooltip tells who set it,
 * when and why. With `showSummary` (Event inbox, SCRUM 438) the tooltip also shows the AI summary,
 * and `empty="placeholder"` shows the empty value instead of a Not rated badge.
 */
export function EventRiskLevel({
  event,
  size = 'sm',
  className,
  showSummary = false,
  empty = 'badge',
}: {
  event: RiskEvent;
  size?: 'sm' | 'default';
  className?: string;
  showSummary?: boolean;
  empty?: 'badge' | 'placeholder';
}) {
  const ai = aiLevelOf(event);
  const level = effectivePriority(event);
  const ack = event.riskAck;
  const beside = showsAiBeside(ai, ack);
  const source = event.origin === 'manual' ? 'manual' : 'ai';
  if (!level && empty === 'placeholder') {
    return (
      <span className="font-mono text-xs text-muted-foreground" aria-label="Not rated">
        {EMPTY_VALUE}
      </span>
    );
  }
  const body = (
    <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap', className)} aria-label={`Risk level ${levelText(ai, ack, source)}`}>
      {level ? (
        <PriorityBadge priority={level} size={size} />
      ) : (
        <Badge variant="outline" className="rounded-[6px] text-muted-foreground">
          Not rated
        </Badge>
      )}
      {beside && <span className="text-xs text-muted-foreground">({aiLabel(ai, source)})</span>}
    </span>
  );
  const summary = showSummary ? event.ai?.summary : null;
  if (!ack && !summary) return body;
  return (
    <Tooltip>
      <TooltipTrigger render={<span className="inline-flex" tabIndex={0} />}>{body}</TooltipTrigger>
      <TooltipContent className="max-w-72 text-xs">
        <span className="flex flex-col gap-1">
          {summary && <span>{summary}</span>}
          {beside && ack?.level && <span>{`${aiLabel(ai, source)}, acknowledged as ${ack.level}`}</span>}
          {ack && (
            <span className={summary ? 'opacity-80' : undefined}>
              Set at acknowledge by {ack.by}, {formatAbsoluteMYT(ack.at)}.{ack.reason ? ` Reason: ${ack.reason}` : ''}
            </span>
          )}
        </span>
      </TooltipContent>
    </Tooltip>
  );
}
