/** Rule values and messages of preventive work. Each value is a prototype assumption to confirm. */
export const PREVENTIVE_CFG = {
  storageKey: 'falcon.preventive.v1',
  schemaVersion: 4,
  reasonMaxLength: 1000,
  titleMaxLength: 120,
  simulatedLatencyMs: 250,
  /** The request steps shown in the tracker, in order. */
  requestSteps: ['Requested', 'Approved', 'Completed'] as const,
  workflowStages: ['To do', 'In progress', 'Done'] as const,
} as const;

export const PREVENTIVE_MESSAGES = {
  forbidden: 'You do not have permission for this step.',
  wrongStage: 'This request is not at that step any more. Reload to see its current step.',
  notAvailable: 'Not available yet: preventive work needs its service.',
  requestEventRequired: 'Choose the event that shows the need.',
  reasonRequired: 'Write why this place needs protection.',
  reasonTooLong: `A reason can have up to ${PREVENTIVE_CFG.reasonMaxLength} characters.`,
  rejectReasonRequired: 'Write why the request is rejected.',
  dateRequired: 'Choose the installation date.',
  photoInvalid: 'This photo cannot be read. Choose a JPEG or PNG image.',
  recordRequired: 'Add the protection before completing the request.',
  dateInPast: 'The installation date cannot be in the past.',
  titleRequired: 'Write what needs to be done.',
  titleTooLong: `A title can have up to ${PREVENTIVE_CFG.titleMaxLength} characters.`,
  assigneeRequired: 'Choose who does the work.',
  eventRequired: 'Choose the event this work comes from.',
} as const;

/** Captions of the request steps, as staging words them. */
export const STEP_SHORT: Record<(typeof PREVENTIVE_CFG.requestSteps)[number], string> = {
  Requested: 'Field team requests',
  Approved: 'Operator approves and sets the date',
  Completed: 'Installation done',
};

/** Where a request came from, as its chip reads. Staging requests have no source. */
export const REQUEST_SOURCE_LABEL: Record<import('./types.ts').RequestSource, string> = {
  field_report: 'Field report',
  ai_priority_site: 'AI priority site',
  map: 'Map',
};
