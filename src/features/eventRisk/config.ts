/**
 * Rule values for setting the risk level when an event is acknowledged (TFV 342).
 * Each value is a prototype assumption to confirm with the PRD owner.
 */
export const EVENT_RISK_CFG = {
  /** Levels offered in the acknowledge dialog. Critical stays an AI level only. */
  levels: ['High', 'Medium', 'Low'] as const,
  /** Roles with events.acknowledge. */
  acknowledgeRoles: ['Admin', 'Operator'] as readonly string[],
  /** The story keeps the level fixed after acknowledge, and there is no adjust outside it. */
  allowAdjustOutsideAcknowledge: false,
  reasonMaxLength: 300,
  simulatedLatencyMs: 150,
} as const;

export const EVENT_RISK_STORAGE_KEY = 'falcon.eventRisk.v1';
export const EVENT_RISK_SCHEMA_VERSION = 2;

/** Exact user facing messages. */
export const EVENT_RISK_MESSAGES = {
  reasonRequired: 'Write a reason for the new risk level.',
  reasonTooLong: `A reason can have up to ${EVENT_RISK_CFG.reasonMaxLength} characters.`,
  alreadyAcknowledged: 'This event is already acknowledged. Its risk level cannot change.',
  forbidden: 'You do not have permission to acknowledge events.',
  notRated: 'not rated',
} as const;
