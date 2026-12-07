/**
 * Pure rules for the risk level at acknowledge (TFV 342). No React, no storage.
 */
import { EVENT_RISK_CFG, EVENT_RISK_MESSAGES } from './config.ts';
import type { AckLevel, AiLevel, RiskAcknowledgement } from './types.ts';
import type { UserRole } from '../../lib/permissions.ts';

/** events.acknowledge (Admin and Operator by default). */
export const canAcknowledge = (role: UserRole) => EVENT_RISK_CFG.acknowledgeRoles.includes(role);

/** The dialog starts at the AI level (FR 2). Critical starts at High, the highest level the dialog offers. */
export function startLevel(aiLevel: AiLevel): AckLevel | null {
  return aiLevel === 'Critical' ? 'High' : aiLevel;
}

/** A reason is required when the chosen level differs from the AI level, or when an event with no AI level gets one (FR 3, FR 6). */
export function reasonRequired(aiLevel: AiLevel, level: AckLevel | null): boolean {
  return level !== null && level !== startLevel(aiLevel);
}

/** The exact message that blocks acknowledge, or undefined when it can go ahead. */
export function validateAcknowledge(aiLevel: AiLevel, level: AckLevel | null, reason: string): string | undefined {
  const trimmed = reason.trim();
  if (trimmed.length > EVENT_RISK_CFG.reasonMaxLength) return EVENT_RISK_MESSAGES.reasonTooLong;
  if (reasonRequired(aiLevel, level) && !trimmed) return EVENT_RISK_MESSAGES.reasonRequired;
  return undefined;
}

/** The level that counts: the acknowledged level when it exists, otherwise the AI level (FR 10). */
export function effectiveLevel(aiLevel: AiLevel, ack?: Pick<RiskAcknowledgement, 'level'> | null): AiLevel {
  return ack?.level ?? aiLevel;
}

/** Where the original level came from: the AI for camera events, the operator for manual events (TFV 358). */
export type LevelSource = 'ai' | 'manual';

/** "AI: High", "AI: not rated", or "Set at create: High" for a manual event. */
export const aiLabel = (aiLevel: AiLevel, source: LevelSource = 'ai') =>
  source === 'manual' ? `Set at create: ${aiLevel ?? EVENT_RISK_MESSAGES.notRated}` : `AI: ${aiLevel ?? EVENT_RISK_MESSAGES.notRated}`;

/** True when the level shown differs from the AI level, so the AI level must show beside it (FR 8). */
export function showsAiBeside(aiLevel: AiLevel, ack?: Pick<RiskAcknowledgement, 'level'> | null): boolean {
  return Boolean(ack?.level) && ack!.level !== aiLevel;
}

/** "Low (AI: High)", "Medium (AI: not rated)", "High" or "Not rated". */
export function levelText(aiLevel: AiLevel, ack?: Pick<RiskAcknowledgement, 'level'> | null, source: LevelSource = 'ai'): string {
  const level = effectiveLevel(aiLevel, ack);
  if (!level) return 'Not rated';
  return showsAiBeside(aiLevel, ack) ? `${level} (${aiLabel(aiLevel, source)})` : level;
}

/** The event history line (FR 9): "AI: High, changed to Low by Daniel Tan. Reason: ..." */
export function historyLine(ack: RiskAcknowledgement): string {
  const reason = ack.reason?.trim() ? ` Reason: ${ack.reason.trim()}` : '';
  const label = aiLabel(ack.aiLevel, ack.source);
  if (!ack.level) return `${label}, acknowledged without a risk level by ${ack.by}.${reason}`;
  if (ack.level === ack.aiLevel) return `${label}, kept at ${ack.level} by ${ack.by}.${reason}`;
  return `${label}, changed to ${ack.level} by ${ack.by}.${reason}`;
}
