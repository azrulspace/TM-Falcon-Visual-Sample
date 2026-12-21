import React, { useState } from 'react';
import { ChevronDown, History, Info, Sparkles } from 'lucide-react';
import { PriorityBadge } from '@/components/common/PriorityBadge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { RiskProbabilityBar } from '@/components/events/detail/RiskProbabilityBar';
import { aiSectionModel, formatProbabilities } from '@/data/eventAiRules';
import { aiLevelOf } from '@/data/eventSelectors';
import type { FalconEvent } from '@/data/events';
import { levelText, showsAiBeside } from '@/features/eventRisk/rules';
import { formatEventDate } from '@/lib/dateTime';
import { cn } from '@/lib/utils';
import { useUiMode } from '@/hooks/useUiMode';

type RiskEvent = Pick<FalconEvent, 'ai' | 'riskAck' | 'riskLevel' | 'priority' | 'aiRated' | 'state'> & Partial<Pick<FalconEvent, 'origin' | 'createdBy'>>;

export interface RiskAssessmentCardProps {
  event: RiskEvent;
  /** True for a role with events.acknowledge. */
  canAcknowledge?: boolean;
  /** Opens the acknowledge dialog, the only place the level can be set. */
  onAcknowledge?: () => void;
  /** Opens the event history. */
  onOpenHistory?: () => void;
  historyTriggerRef?: React.Ref<HTMLButtonElement>;
  className?: string;
}

function Cell({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1 border-b border-border pb-3">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-mono text-xs text-foreground break-all">{children}</dd>
    </div>
  );
}

/**
 * Risk assessment of an event (SCRUM 438, TFV 342): level badge, summary, the probability bar and the
 * models, with the acknowledge note at the foot. It is read only: the level is set once, in the
 * acknowledge dialog. Used on the event page and the case page. No AI record and no acknowledged
 * level: nothing renders.
 */
export const RiskAssessmentCard: React.FC<RiskAssessmentCardProps> = ({ event, canAcknowledge = false, onAcknowledge, onOpenHistory, historyTriggerRef, className }) => {
  const { isTablet } = useUiMode();
  const [modelsOpen, setModelsOpen] = useState(true);
  const model = aiSectionModel(event.ai);
  const ack = event.riskAck;
  const aiLevel = aiLevelOf(event);
  const ackWithLevel = Boolean(ack?.level);
  const manual = event.origin === 'manual';
  if (!model && !ackWithLevel && !manual) return null;

  const differs = ackWithLevel && showsAiBeside(aiLevel, ack);
  const beforeAcknowledge = event.state === 'New' && !ack;
  const probabilities = event.ai?.probabilities ? { Low: event.ai.probabilities.Low, Medium: event.ai.probabilities.Medium, High: event.ai.probabilities.High } : null;
  const modelRows = model?.rows.filter((row) => row.label === 'Risk model' || row.label === 'Summary model') ?? [];
  const confidence = model?.rows.find((row) => row.label === 'Confidence')?.value;

  const note = beforeAcknowledge ? (
    <>
      {manual ? 'You can change the risk level when you acknowledge this event.' : 'AI ratings can be wrong. You can set the risk level when you acknowledge this event.'}
      {canAcknowledge && onAcknowledge && (
        <>
          {' '}
          <button type="button" onClick={onAcknowledge} className="font-semibold text-primary hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-primary rounded-xs">
            Acknowledge
          </button>
        </>
      )}
    </>
  ) : differs && ack ? (
    <>
      Acknowledged as {levelText(aiLevel, ack, manual ? 'manual' : 'ai')} by {ack.by}, {formatEventDate(ack.at)} MYT.
      {ack.reason ? ` Reason: ${ack.reason}` : ''}
    </>
  ) : null;

  return (
    <section aria-labelledby="risk-assessment-heading" data-testid="risk-assessment-card" className={cn('flex flex-col rounded-xl border border-border bg-card overflow-hidden', className)}>
      <div className="flex min-h-12 flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2 select-none">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <Sparkles className="size-4 shrink-0 text-primary" strokeWidth={1.5} />
          <h2 id="risk-assessment-heading" className="text-sm font-semibold text-foreground">
            Risk assessment
          </h2>
          {manual && (
            <span data-testid="risk-state-chip" className="inline-flex h-6 items-center rounded-md border border-border bg-muted px-2 text-xs font-medium text-muted-foreground">
              Manual
            </span>
          )}
          {model && (
            <span data-testid="risk-state-chip" className="inline-flex h-6 items-center rounded-md border border-border bg-muted px-2 text-xs font-medium text-muted-foreground">
              AI generated
            </span>
          )}
        </div>
        {onOpenHistory && (
          <Button ref={historyTriggerRef} type="button" variant="ghost" size="sm" onClick={onOpenHistory} data-testid="risk-history-btn" className={cn('gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground', isTablet ? 'h-11 px-3.5' : 'h-8 px-3')}>
            <History className="size-3.5" strokeWidth={1.5} />
            <span>History</span>
          </Button>
        )}
      </div>

      {manual && (
        <div className="flex flex-col gap-3 p-5">
          <div className="flex flex-wrap items-center gap-3">
            {aiLevel && <PriorityBadge priority={aiLevel as 'High' | 'Medium' | 'Low'} size="default" />}
            <span className="text-xs text-muted-foreground">Set at create{event.createdBy ? ` by ${event.createdBy}` : ''}</span>
          </div>
          <p className="text-xs text-muted-foreground">No AI assessment runs on a manual event. The level chosen at create is its level.</p>
        </div>
      )}

      {model && (
        <div className="flex flex-col gap-4 p-5">
          {model.status === 'failed' ? (
            <div role="alert" className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-destructive">AI rating failed</span>
              {model.note && <span className="text-xs text-muted-foreground">{model.note}</span>}
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-3">
                {model.badge && model.badge !== 'Not rated' ? (
                  <PriorityBadge priority={model.badge as 'High' | 'Medium' | 'Low'} size="default" />
                ) : (
                  <Badge variant="outline" className="rounded-[6px] text-muted-foreground">
                    Not rated
                  </Badge>
                )}
                {confidence && <span className="text-xs text-muted-foreground">Confidence {confidence}</span>}
              </div>
              {model.summary ? <p className="text-sm leading-relaxed text-foreground whitespace-normal break-words">{model.summary}</p> : model.note && <p className="text-xs text-muted-foreground">{model.note}</p>}
              {probabilities && <RiskProbabilityBar probabilities={probabilities} minVisiblePx={3} tooltipText={formatProbabilities(event.ai!.probabilities!)} />}
              {modelRows.length > 0 && (
                <div className="border-t border-border pt-3">
                  <button type="button" aria-expanded={modelsOpen} onClick={() => setModelsOpen((open) => !open)} className="flex h-9 w-full items-center justify-between text-left text-xs font-semibold text-muted-foreground hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-primary rounded-xs">
                    Model details
                    <ChevronDown className={cn('size-4 transition-transform', modelsOpen && 'rotate-180')} strokeWidth={1.5} />
                  </button>
                  {modelsOpen && (
                    <dl className="mt-2 grid grid-cols-1 gap-x-8 gap-y-3 md:grid-cols-2">
                      {modelRows.map((row) => (
                        <Cell key={row.label} label={row.label}>
                          {row.value}
                        </Cell>
                      ))}
                    </dl>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {note && (
        <div className={cn('px-5 pb-5', !model && 'pt-5')}>
          <p role="note" className="flex items-start gap-2 rounded-lg border border-border bg-muted px-3 py-2 text-xs text-muted-foreground">
            <Info className="mt-0.5 size-4 shrink-0" strokeWidth={1.5} />
            <span>{note}</span>
          </p>
        </div>
      )}
    </section>
  );
};
