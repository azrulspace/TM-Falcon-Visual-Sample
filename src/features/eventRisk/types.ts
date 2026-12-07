/** Risk level set at acknowledge (TFV 342). The AI level of an event never changes. */
export type AckLevel = 'High' | 'Medium' | 'Low';
/** The AI risk level of an event. Critical exists for AI levels only. Null means not rated. */
export type AiLevel = 'Critical' | 'High' | 'Medium' | 'Low' | null;

export interface RiskAcknowledgement {
  eventId: string;
  /** Stored as it was at acknowledge, so the history line stays true. */
  aiLevel: AiLevel;
  /** Level chosen at acknowledge. Null when an event with no AI level was acknowledged without one. */
  level: AckLevel | null;
  reason?: string;
  by: string;
  at: string;
  /** 'manual' when the original level was set by the operator at create (TFV 358). */
  source?: 'ai' | 'manual';
}

export interface EventRiskDocument {
  schemaVersion: number;
  revision: number;
  acknowledgements: RiskAcknowledgement[];
  /** Audit line written once when older data was migrated. */
  migration?: string;
}

export interface AcknowledgeInput {
  eventId: string;
  aiLevel: AiLevel;
  level: AckLevel | null;
  reason: string;
  source?: 'ai' | 'manual';
}
