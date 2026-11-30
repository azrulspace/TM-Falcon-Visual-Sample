import { useEffect } from 'react';
import { useAppContext } from '@/contexts/AppContext';
import { getRoleFromAccountLabel } from '@/lib/permissions';
import { DEFAULT_SITE_ID } from './config';
import { sitesApi, useSitesState } from './store';

const SELECTED_KEY = 'falcon_selected_site_ref';

/**
 * Keeps the adapter in step with the signed in role, and keeps the header site selection
 * on the same site when it is renamed or deleted (here, in another tab, or before a reload).
 */
export function SitesBootstrap() {
  const { accountLabel, selectedSite, setSelectedSite } = useAppContext();
  const doc = useSitesState();
  useEffect(() => {
    sitesApi.setRole(getRoleFromAccountLabel(accountLabel), accountLabel || 'Admin (sample)');
  }, [accountLabel]);

  useEffect(() => {
    const match = doc.sites.find((site) => site.name === selectedSite);
    if (match) {
      localStorage.setItem(SELECTED_KEY, JSON.stringify({ id: match.id, name: match.name }));
      return;
    }
    // The name is gone: follow the same site by id, or fall back to the default site.
    const stored = JSON.parse(localStorage.getItem(SELECTED_KEY) ?? 'null') as { id: string; name: string } | null;
    if (stored?.name !== selectedSite) return;
    const next = doc.sites.find((site) => site.id === stored.id) ?? doc.sites.find((site) => site.id === DEFAULT_SITE_ID);
    if (next) setSelectedSite(next.name);
  }, [doc, selectedSite, setSelectedSite]);
  return null;
}
