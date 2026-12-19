/** The single Field Team settings store. Prototype data in development and the demo build only. */
import { createBrowserTextStorage } from '@/lib/jsonStorage';
import { preventivePreview } from '@/features/preventive/store';
import { FIELD_CFG } from './config';
import { createFieldSettingsStore, readOnlyFieldSettingsStore } from './settings';

export const fieldSettingsStore = preventivePreview ? createFieldSettingsStore(createBrowserTextStorage(FIELD_CFG.settingsKey)) : readOnlyFieldSettingsStore;
