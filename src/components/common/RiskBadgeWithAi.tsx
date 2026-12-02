import { aiLevelOf } from '@/data/eventSelectors';
import type { FalconEvent } from '@/data/events';
import { EventRiskLevel } from '@/features/eventRisk/EventRiskLevel';

/**
 * The effective level badge with the AI level beside it when they differ ("Low (AI: High)",
 * "Medium (AI: not rated)"). Renders nothing when the event is not rated and not acknowledged.
 */
export function RiskBadgeWithAi({ event, size = 'default' }: { event: Pick<FalconEvent, 'ai' | 'riskAck' | 'riskLevel' | 'priority' | 'aiRated'>; size?: 'sm' | 'default' }) {
  if (!aiLevelOf(event) && !event.riskAck?.level) return null;
  return <EventRiskLevel event={event} size={size} />;
}
