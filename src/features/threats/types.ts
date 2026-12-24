/** Threat types of TFV 357. Every device, event and case belongs to exactly one threat. */
export type ThreatId = 'animal' | 'construction' | 'theft';

/**
 * The sections of a threat page. Animal and rodent is grouped by the work of an operator (patterns,
 * events, protection); the other threats keep the structure agreed with the developers (Dec 2026).
 */
export type ThreatSection = 'analysis' | 'deterrent' | 'preventive' | 'patterns' | 'events' | 'protection';

/** The pages inside a section. Each threat uses only the ones its structure lists. */
export type ThreatPageId =
  | 'live'
  | 'events'
  | 'list'
  | 'history'
  | 'hotspots'
  | 'predictive'
  | 'inventory'
  | 'effectiveness'
  | 'design'
  | 'methods'
  | 'requests'
  | 'schedule'
  | 'workflow';

/** Functions a role can hold per threat (permissions by threat and by function). */
export type ThreatFunction =
  | 'events.view'
  | 'events.manage'
  | 'analytics.view'
  | 'deterrent.view'
  | 'deterrent.manage'
  /** Request a roller inspection or record a crossing observation. */
  | 'deterrent.observe'
  /** Set the date of a roller inspection, return it or reject it. */
  | 'deterrent.schedule'
  | 'preventive.view'
  | 'preventive.request'
  | 'preventive.approve'
  | 'preventive.record'
  | 'preventive.manage'
  | 'cases.view'
  | 'cases.manage';

export interface ThreatPageDefinition {
  id: ThreatPageId;
  label: string;
  /** One line shown under the section tabs. */
  description: string;
  requires: ThreatFunction;
  /** Work on this page always starts from an event (Event to workflow). */
  eventRequired?: boolean;
}

export interface ThreatSectionDefinition {
  id: ThreatSection;
  label: string;
  /** One line shown under the threat name while this section is open. */
  description?: string;
  pages: ThreatPageDefinition[];
}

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
