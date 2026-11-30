/** Addresses of the asset register. The older pole, span, device and map pages keep their own. */
const OTHER_ASSET_PAGES = ['poles', 'maps', 'cable-spans', 'inventory', 'devices'];

export type RegisterTab = 'asset' | 'cable' | 'rollers' | 'categories' | 'feature_states' | 'import';

export const REGISTER_TABS: Array<{ key: RegisterTab; label: string; title: string; route: string }> = [
  { key: 'asset', label: 'Asset', title: 'Assets', route: '/assets' },
  { key: 'cable', label: 'Cable', title: 'Cables', route: '/cables' },
  { key: 'rollers', label: 'Passive Protection', title: 'Passive Protection', route: '/assets/rollers' },
  { key: 'categories', label: 'Categories', title: 'Categories', route: '/assets/categories' },
  { key: 'feature_states', label: 'Feature states', title: 'Feature states', route: '/assets/feature_states' },
  { key: 'import', label: 'Import', title: 'Import', route: '/assets/import' },
];

export function isRegisterPath(path: string): boolean {
  if (path === '/assets' || path === '/cables' || path.startsWith('/cables/')) return true;
  const part = path.match(/^\/assets\/([^/]+)/)?.[1];
  return Boolean(part) && !OTHER_ASSET_PAGES.includes(part!);
}

export const assetPath = (id: string) => `/assets/${encodeURIComponent(id)}`;
export const cablePath = (id: string) => `/cables/${encodeURIComponent(id)}`;
export const rollerPath = (id: string) => `/assets/rollers/${encodeURIComponent(id)}`;
export const rollerMapPath = (id: string) => `/assets/maps?layer=rollers&id=${encodeURIComponent(id)}`;
export const importPath = (id: string) => `/assets/import/${encodeURIComponent(id)}`;
