import { useEffect } from 'react';
import { useAppContext } from '@/contexts/AppContext';
import { getRoleFromAccountLabel } from '@/lib/permissions';
import { sitesApi } from './store';

/** Keeps the adapter in step with the signed in role and name, so it refuses writes like a server. */
export function SitesBootstrap() {
  const { accountLabel } = useAppContext();
  useEffect(() => {
    sitesApi.setRole(getRoleFromAccountLabel(accountLabel), accountLabel || 'Admin (sample)');
  }, [accountLabel]);
  return null;
}
