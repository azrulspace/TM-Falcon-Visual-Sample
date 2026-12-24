/**
 * Saved views of the History and patterns, kept in this browser (prototype). A view is a name and the
 * address of its query, so loading one is the same as opening a link.
 */
export interface SavedView {
  id: string;
  name: string;
  /** `historyParams(query)` as a string. */
  params: string;
  savedAt: string;
}

const KEY = 'falcon_history_views';

export function listViews(): SavedView[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(parsed) ? (parsed as SavedView[]) : [];
  } catch {
    return [];
  }
}

export function saveView(name: string, params: string, now: Date): SavedView[] {
  const views = [...listViews(), { id: `${now.getTime()}`, name: name.trim() || 'Untitled view', params, savedAt: now.toISOString() }];
  localStorage.setItem(KEY, JSON.stringify(views));
  return views;
}

export function deleteView(id: string): SavedView[] {
  const views = listViews().filter((view) => view.id !== id);
  localStorage.setItem(KEY, JSON.stringify(views));
  return views;
}
