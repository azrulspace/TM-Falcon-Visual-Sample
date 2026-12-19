/** The single field inspection store. Prototype data in development and the demo build only. */
import { createBrowserTextStorage } from '@/lib/jsonStorage';
import { preventivePreview } from '@/features/preventive/store';
import { FIELD_CFG } from './config';
import { createFieldInspectionStore, readOnlyFieldInspectionStore } from './inspections';

export const fieldInspectionStore = preventivePreview ? createFieldInspectionStore(createBrowserTextStorage(FIELD_CFG.inspectionKey)) : readOnlyFieldInspectionStore;
