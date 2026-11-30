import { useEffect } from 'react';
import { useAppContext } from '@/contexts/AppContext';
import { getRoleFromAccountLabel } from '@/lib/permissions';
import { assetsApi } from './store';

/** Keeps the asset adapter in step with the signed in role. */
export function AssetsBootstrap() {
  const { accountLabel } = useAppContext();
  useEffect(() => {
    assetsApi.setRole(getRoleFromAccountLabel(accountLabel), accountLabel || 'Admin (sample)');
  }, [accountLabel]);
  return null;
}
