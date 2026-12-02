import React from 'react';
import { History, Sparkles } from 'lucide-react';
import { PriorityBadge } from '@/components/common/PriorityBadge';
import { Badge } from '@/components/ui/badge';
import { formatEventDate } from '@/lib/dateTime';
import { aiSectionModel } from '@/data/eventAiRules';
import { aiLevelOf } from '@/data/eventSelectors';
import type { FalconEvent } from '@/data/events';
import { EventRiskLevel } from '@/features/eventRisk/EventRiskLevel';
import { levelText, showsAiBeside } from '@/features/eventRisk/rules';

type AiEvent = Pick<FalconEvent, 'ai' | 'riskAck' | 'riskLevel' | 'priority' | 'aiRated'>;

/** "AI rating" caption: the PRD asks the page to label the result as an AI rating. */
export const AI_RATING_CAPTION = 'AI rating. A wrong rating can hide a real danger, so check the evidence.';

/**
 * The effective level badge with the AI level beside it when they differ ("Low (AI: High)",
 * "Medium (AI: not rated)"). Renders nothing when the event is not rated and not acknowledged.
 */
export function RiskBadgeWithAi({ event, size = 'default' }: { event: AiEvent; size?: 'sm' | 'default' }) {
  if (!aiLevelOf(event) && !event.riskAck?.level) return null;
  return <EventRiskLevel event={event} size={size} />;
}

function Row({ label, children, wide = false }: { label: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className={wide ? 'flex flex-col gap-1 md:col-span-2' : 'flex flex-col gap-1'}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-xs text-foreground">{children}</dd>
    </div>
  );
}

export interface AiRiskSectionProps {
  event: AiEvent;
  /** Opens the event history (quiet link). */
  onOpenHistory?: () => void;
  /** Receives focus back when the history sheet closes. */
  historyTriggerRef?: React.Ref<HTMLButtonElement>;
  className?: string;
}

/**
 * AI risk section (SCRUM 438 scope item 4, TFV 342). Shown inside the Detection specification card
 * and on the case page. No ai record and no acknowledged level: nothing renders.
 */
export const AiRiskSection: React.FC<AiRiskSectionProps> = ({ event, onOpenHistory, historyTriggerRef, className }) => {
  const ai = event.ai ?? null;
  const ack = event.riskAck;
  const aiLevel = aiLevelOf(event);
  const showAck = Boolean(ack?.level) && showsAiBeside(aiLevel, ack);
  if (!ai && !showAck) return null;
  const model = aiSectionModel(ai);

  const ackRow = showAck && ack && (
    <Row label="Acknowledged level" wide>
      <span className="font-semibold">{levelText(aiLevel, ack)}</span>
      <span className="mt-0.5 block text-muted-foreground">
        by {ack.by}, {formatEventDate(ack.at)}
      </span>
      {ack.reason && <span className="block text-muted-foreground">Reason: {ack.reason}</span>}
    </Row>
  );

  const historyLink = onOpenHistory && (
    <button ref={historyTriggerRef} type="button" onClick={onOpenHistory} className="inline-flex w-fit items-center gap-1 text-xs font-medium text-primary hover:underline">
      <History className="size-3.5" strokeWidth={1.5} />
      History
    </button>
  );

  return (
    <section aria-labelledby="ai-risk-heading" data-testid="ai-risk-section" className={className ?? 'flex flex-col gap-3'}>
      <div className="flex items-center justify-between gap-2">
        <h3 id="ai-risk-heading" className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
          <Sparkles className="size-4 text-primary" strokeWidth={1.5} />
          {ai ? 'AI risk' : 'Risk level'}
        </h3>
        {historyLink}
      </div>

      {model?.status === 'failed' && (
        <div className="flex flex-col gap-1">
          <span className="text-xs font-semibold text-destructive">AI rating failed</span>
          {model.note && <span className="text-xs text-muted-foreground">{model.note}</span>}
        </div>
      )}

      {model?.status === 'done' && (
        <>
          <div className="flex flex-col gap-1.5">
            <span>
              {model.badge && model.badge !== 'Not rated' ? (
                <PriorityBadge priority={model.badge as 'High' | 'Medium' | 'Low'} size="sm" />
              ) : (
                <Badge variant="outline" className="rounded-[6px] text-muted-foreground">
                  Not rated
                </Badge>
              )}
            </span>
            <span className="text-xs text-muted-foreground">{AI_RATING_CAPTION}</span>
          </div>
          {model.summary && <p className="text-xs leading-relaxed text-foreground whitespace-normal break-words">{model.summary}</p>}
          {model.note && <p className="text-xs text-muted-foreground">{model.note}</p>}
          <dl className="grid grid-cols-1 gap-x-8 gap-y-3 md:grid-cols-2">
            {model.rows.map((row) => (
              <Row key={row.label} label={row.label}>
                <span className={row.label.endsWith('model') ? 'font-mono' : undefined}>{row.value}</span>
              </Row>
            ))}
            {ackRow}
          </dl>
        </>
      )}

      {model?.status !== 'done' && ackRow && <dl className="grid grid-cols-1 gap-3 md:grid-cols-2">{ackRow}</dl>}
    </section>
  );
};
