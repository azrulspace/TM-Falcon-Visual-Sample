/**
 * Field Team settings an Admin sets on the web: the inspection checklist template and the extra
 * sources the AI assist explains its cards with. One JSON document kept in this browser in the
 * prototype; production gets the read only adapter. Pure: no React.
 */
import { createMemoryTextStorage, type TextStorage } from '../../lib/jsonStorage.ts';
import type { UserRole } from '../../lib/permissions.ts';
import { FIELD_CFG, FIELD_MESSAGES } from './config.ts';
import { FieldError } from './inspections.ts';

/** Extra facts the AI assist may add to a card. The forecast is always the base and cannot be turned off. */
export type AiSource = 'eventDensity' | 'openRequests';

export interface FieldSettingsChange {
  what: 'checklist' | 'aiSources';
  by: string;
  role: UserRole;
  at: string;
}

export interface FieldSettingsDocument {
  schemaVersion: number;
  revision: number;
  checklist: string[];
  aiSources: Record<AiSource, boolean>;
  /** Every change, newest first. */
  history: FieldSettingsChange[];
}

export interface FieldSettingsStore {
  readonly available: boolean;
  getSnapshot(): FieldSettingsDocument;
  subscribe(listener: () => void): () => void;
  saveChecklist(items: string[], actor: { name: string; role: UserRole }): FieldSettingsDocument;
  saveAiSources(sources: Record<AiSource, boolean>, actor: { name: string; role: UserRole }): FieldSettingsDocument;
}

export const DEFAULT_FIELD_SETTINGS: FieldSettingsDocument = {
  schemaVersion: FIELD_CFG.schemaVersion,
  revision: 0,
  checklist: [...FIELD_CFG.checklist],
  aiSources: { eventDensity: false, openRequests: false },
  history: [],
};

/** Only Admin sets the checklist and the AI assist sources. */
export const canEditFieldSettings = (role: UserRole) => role === 'Admin';

/** A checklist has 1 to the most items, each with text up to the limit, and no item twice. */
export function validateChecklist(items: string[]): string | undefined {
  const clean = items.map((item) => item.trim());
  if (clean.length < 1 || clean.some((item) => !item)) return FIELD_MESSAGES.checklistEmpty;
  if (clean.length > FIELD_CFG.checklistMaxItems) return FIELD_MESSAGES.checklistTooMany;
  if (clean.some((item) => item.length > FIELD_CFG.checklistItemMaxLength)) return FIELD_MESSAGES.checklistItemTooLong;
  if (new Set(clean.map((item) => item.toLowerCase())).size !== clean.length) return FIELD_MESSAGES.checklistDuplicate;
  return undefined;
}

function parse(text: string | null): FieldSettingsDocument {
  if (!text) return DEFAULT_FIELD_SETTINGS;
  try {
    const value = JSON.parse(text) as Partial<FieldSettingsDocument>;
    if (value.schemaVersion !== FIELD_CFG.schemaVersion || !Array.isArray(value.checklist) || !value.aiSources) return DEFAULT_FIELD_SETTINGS;
    return { ...DEFAULT_FIELD_SETTINGS, ...value, aiSources: { ...DEFAULT_FIELD_SETTINGS.aiSources, ...value.aiSources }, history: value.history ?? [] } as FieldSettingsDocument;
  } catch {
    return DEFAULT_FIELD_SETTINGS;
  }
}

export function createFieldSettingsStore(storage: TextStorage = createMemoryTextStorage(FIELD_CFG.settingsKey), now: () => Date = () => new Date()): FieldSettingsStore {
  const listeners = new Set<() => void>();
  let doc = parse(storage.read());
  storage.onExternalChange(() => {
    doc = parse(storage.read());
    listeners.forEach((listener) => listener());
  });
  const commit = (next: FieldSettingsDocument) => {
    doc = next;
    try {
      storage.write(JSON.stringify(doc));
    } catch {
      // Storage can be full or blocked. The change lasts until reload.
    }
    listeners.forEach((listener) => listener());
    return doc;
  };
  const guard = (role: UserRole) => {
    if (!canEditFieldSettings(role)) throw new FieldError('forbidden', FIELD_MESSAGES.settingsForbidden);
  };
  const change = (what: FieldSettingsChange['what'], actor: { name: string; role: UserRole }): FieldSettingsChange => ({ what, by: actor.name, role: actor.role, at: now().toISOString() });
  return {
    available: true,
    getSnapshot: () => doc,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    saveChecklist(items, actor) {
      guard(actor.role);
      const error = validateChecklist(items);
      if (error) throw new FieldError('validation', error);
      return commit({ ...doc, revision: doc.revision + 1, checklist: items.map((item) => item.trim()), history: [change('checklist', actor), ...doc.history] });
    },
    saveAiSources(sources, actor) {
      guard(actor.role);
      return commit({ ...doc, revision: doc.revision + 1, aiSources: { ...sources }, history: [change('aiSources', actor), ...doc.history] });
    },
  };
}

/** Production adapter while no field service exists: the default settings, and writes refused. */
export const readOnlyFieldSettingsStore: FieldSettingsStore = {
  available: false,
  getSnapshot: () => DEFAULT_FIELD_SETTINGS,
  subscribe: () => () => undefined,
  saveChecklist() {
    throw new FieldError('not_available', FIELD_MESSAGES.notAvailable);
  },
  saveAiSources() {
    throw new FieldError('not_available', FIELD_MESSAGES.notAvailable);
  },
};
