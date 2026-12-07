/** Threat types of TFV 357. Every device, event and case belongs to exactly one threat. */
export type ThreatId = 'animal' | 'construction' | 'theft';

/** The seven tabs of a threat page, in the order of FR 3. */
export type ThreatTab = 'analytics' | 'configuration' | 'assets' | 'devices' | 'protections' | 'events' | 'cases';

/** Functions a role can hold per threat (permissions by threat and by function). */
export type ThreatFunction =
  | 'events.view'
  | 'events.manage'
  | 'cases.view'
  | 'cases.manage'
  | 'devices.view'
  | 'devices.manage'
  | 'protections.view'
  | 'protections.manage'
  | 'analytics.view'
  | 'threats.configure';

export interface ThreatDefinition {
  id: ThreatId;
  /** Sidebar and page title, sentence case (TFV 357 naming). */
  name: string;
  /** One line purpose under the page title. */
  description: string;
  /** Detector object groups watched for this threat (Device > Detection). Proposal to confirm. */
  detectionGroups: readonly string[];
  /** Protection methods in place. Rollers sit under Animal and rodent. */
  protections: readonly string[];
}

/** A rule or parameter of a threat. Empty until the rules are decided (separate story). */
export interface ThreatRule {
  id: string;
  label: string;
  value: string;
}

export interface ThreatConfigAuditEntry {
  id: string;
  threatId: ThreatId;
  ruleId: string;
  before: string;
  after: string;
  by: string;
  at: string;
}

export interface ThreatConfiguration {
  threatId: ThreatId;
  rules: ThreatRule[];
  audit: ThreatConfigAuditEntry[];
}
