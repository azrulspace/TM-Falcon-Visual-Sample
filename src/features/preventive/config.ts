/** Rule values and messages of preventive work. Each value is a prototype assumption to confirm. */
export const PREVENTIVE_CFG = {
  storageKey: 'falcon.preventive.v1',
  schemaVersion: 2,
  reasonMaxLength: 300,
  titleMaxLength: 120,
  simulatedLatencyMs: 250,
  /** The request steps shown in the tracker, in order. */
  requestSteps: ['Requested', 'Approved', 'Scheduled', 'Recorded', 'Completed'] as const,
  workflowStages: ['To do', 'In progress', 'Done'] as const,
} as const;

export const WORK_KINDS = [
  { value: 'inspection', label: 'Site inspection' },
  { value: 'maintenance', label: 'Roller maintenance' },
  { value: 'replacement', label: 'Roller replacement' },
  { value: 'other', label: 'Other work' },
] as const;

export const PREVENTIVE_MESSAGES = {
  forbidden: 'You do not have permission for this step.',
  wrongStage: 'This request is not at that step any more. Reload to see its current step.',
  notAvailable: 'Not available yet: preventive work needs its service.',
  cableRequired: 'Choose the cable span that needs rollers.',
  reasonRequired: 'Write why the rollers are needed.',
  reasonTooLong: `A reason can have up to ${PREVENTIVE_CFG.reasonMaxLength} characters.`,
  rejectReasonRequired: 'Write why the request is rejected.',
  dateRequired: 'Choose the installation date.',
  dateInPast: 'The installation date cannot be in the past.',
  lengthRequired: 'Enter the installed length in metres.',
  installedRequired: 'Enter the date the rollers were installed.',
  installedInFuture: 'Record the installation after it happens. The date cannot be in the future.',
  titleRequired: 'Write what needs to be done.',
  titleTooLong: `A title can have up to ${PREVENTIVE_CFG.titleMaxLength} characters.`,
  assigneeRequired: 'Choose who does the work.',
  eventRequired: 'Choose the event this work comes from.',
} as const;

/** Who acts at each step, as agreed: field team, operator, operator, admin, operator or admin. */
export const STEP_ACTORS: Record<string, string> = {
  Requested: 'Field team requests the installation',
  Approved: 'Operator approves the installation',
  Scheduled: 'Operator arranges the installation date',
  Recorded: 'Admin inserts the installation record',
  Completed: 'Installation complete',
};

/** Short captions for the flow stepper, where the full sentence does not fit. */
export const STEP_SHORT: Record<string, string> = {
  Requested: 'Field team requests',
  Approved: 'Operator approves',
  Scheduled: 'Operator sets the date',
  Recorded: 'Admin records',
  Completed: 'Installation done',
};
