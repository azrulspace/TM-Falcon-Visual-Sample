/** Rule values and messages of the roller records. Each value is a prototype assumption to confirm. */
export const DETERRENT_CFG = {
  storageKey: 'falcon.deterrent.v1',
  schemaVersion: 2,
  noteMaxLength: 300,
  simulatedLatencyMs: 250,
  conditions: ['Good', 'Needs maintenance'] as const,
} as const;

export const CROSSING_LABELS = { successful: 'Successful crossing', unsuccessful: 'Unsuccessful crossing' } as const;

export const DETERRENT_MESSAGES = {
  forbidden: 'You do not have permission to record roller observations.',
  notAvailable: 'Not available yet: roller records need their service.',
  rollerRequired: 'Choose the roller.',
  dateRequired: 'Choose the date.',
  dateInFuture: 'The date cannot be in the future.',
  animalsRequired: 'Enter how many animals tried to cross.',
  remarkRequired: 'Write the remark: why the roller is good or needs maintenance.',
  noteTooLong: `A note can have up to ${DETERRENT_CFG.noteMaxLength} characters.`,
} as const;

/** Design documents the team expects. None is uploaded yet, so each one says so. */
export const DESIGN_REFERENCES = [
  { id: 'drawing', title: 'Roller design drawing', description: 'Dimensions, material and the cable sizes the roller fits.' },
  { id: 'model', title: '3D design model', description: 'The 3D design file of the roller.' },
  { id: 'guide', title: 'Installation guide', description: 'How the field team fits the roller on a span.' },
] as const;
