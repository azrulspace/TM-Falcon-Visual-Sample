/** The page name in the header. Pure, so tests can reach it. */
import { isThreatId, threatById } from '../features/threats/rules.ts';

export interface PageTitle {
  title: string;
  /** True on the page of one record, on forms and on Animal and rodent. The site picker does not apply there. */
  record: boolean;
}

type RecordKind = 'event' | 'asset' | 'cable' | 'roller' | 'site';

interface TitleLookup {
  /** The label of the open sidebar item. */
  section: string;
  /** The code or name of a record, when it exists. */
  name: (kind: RecordKind, id: string) => string | undefined;
}

const FORMS: Record<string, string> = {
  '/events/new': 'Create event',
  '/assets/new': 'New asset',
  '/assets/rollers/new': 'New protection',
  '/assets/inventory/devices/new': 'Register device',
  '/settings/sites/new': 'New site',
};

/** Asset register pages that share the /assets prefix with the asset records. */
const REGISTER_PAGES = new Set(['new', 'rollers', 'categories', 'feature_states', 'import', 'poles', 'maps', 'cable-spans', 'inventory', 'devices']);

/** List pages carry the name of their sidebar item. Record pages carry the code of the record. */
export function pageTitle(path: string, { section, name }: TitleLookup): PageTitle {
  const clean = path.replace(/\/+$/, '') || '/';
  if (FORMS[clean]) return { title: FORMS[clean], record: true };
  const [root, second, third, fourth, fifth, sixth] = clean.split('/').slice(1).map(decodeURIComponent);
  const record = (title: string | undefined, edit = false): PageTitle => ({ title: title ? (edit ? `Edit ${title}` : title) : section, record: true });

  if (root === 'threats' && fourth === 'requests' && fifth) return record(sixth === 'record' ? `Record installation for ${fifth}` : fifth);
  if (root === 'threats' && fourth === 'effectiveness' && fifth) return record(`Effectiveness of ${fifth}`);
  // The site picker changes nothing on the Animal and rodent pages.
  if (root === 'threats' && second === 'animal') return { title: section, record: true };
  if (root === 'events') return second ? record(name('event', second) ?? second) : { title: 'Event inbox', record: false };
  if (root === 'cases') return second ? record(second) : { title: 'Cases', record: false };
  if (root === 'cables' && second) return record(name('cable', second));
  if (root === 'assets') {
    if (second === 'rollers' && third) return record(name('roller', third), fourth === 'edit');
    if (second === 'poles' && third) return record(third);
    if (second === 'inventory' && third === 'devices' && fourth) return record(fourth, fifth === 'edit');
    if (second && !REGISTER_PAGES.has(second)) return record(name('asset', second), third === 'edit');
  }
  if (root === 'settings' && second === 'sites' && third) return record(name('site', third), fourth === 'edit');
  if (root === 'predictive' && isThreatId(second)) return { title: `${threatById(second).name} predictive`, record: false };
  if (root === 'risk') return { title: 'Risk and preventive work', record: false };
  return { title: section, record: false };
}
