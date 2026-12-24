/**
 * Where an old Animal and rodent address lives since its pages were grouped into Patterns, Events and
 * Protection (Dec 2026). Pure, one step: the result is never an old address itself.
 */
import { threatPage, threatPagePath, threatPath, threatSection } from './rules.ts';
import type { ThreatPageId, ThreatSection } from './types.ts';

/** Old sections: their new group, and the pages that left it or changed their name. */
const SECTIONS: Record<string, { to: ThreatSection; pages?: Record<string, ThreatPageId> }> = {
  analysis: { to: 'patterns', pages: { events: 'list', live: 'live' } },
  deterrent: { to: 'protection', pages: { installations: 'inventory', cables: 'inventory' } },
  preventive: { to: 'protection', pages: { schedule: 'requests' } },
};

/** Tabs of the first structure (TFV 357), each one page now. */
const FIRST_TABS: Record<string, ThreatPageId> = {
  analytics: 'history',
  configuration: 'history',
  assets: 'history',
  cases: 'list',
  devices: 'live',
  protections: 'inventory',
};

/** What an old page adds to the query of its new page. */
const ADDED: Record<string, string> = { 'deterrent/cables': 'view=cables', 'preventive/schedule': 'view=calendar' };

/** The new address of an old one, with its record id and query, or null when the address did not move. */
export function movedThreatPath(pathname: string, search: string): string | null {
  const [, root, threatId, section = '', page = '', ...rest] = pathname.replace(/\/+$/, '').split('/');
  if (root !== 'threats' || threatId !== 'animal') return null;
  const query = [ADDED[`${section}/${page}`], search.replace(/^\?/, '')].filter(Boolean).join('&');
  const suffix = query ? `?${query}` : '';
  if (section in FIRST_TABS) return `${threatPagePath('animal', FIRST_TABS[section])}${suffix}`;
  if (!(section in SECTIONS)) return null;
  const { to, pages } = SECTIONS[section];
  const renamed = pages?.[page];
  if (renamed) return `${threatPagePath('animal', renamed)}${suffix}`;
  if (threatPage('animal', to, page)) return `${[threatPath('animal', to, page), ...rest].join('/')}${suffix}`;
  return `${threatPath('animal', to, threatSection('animal', to)!.pages[0].id)}${suffix}`;
}
