import { useEffect } from 'react';
import { useTagSession } from './hooks';
import { tagsApi } from './store';

/**
 * Keeps the adapter in step with the signed in role and name, so the local adapter
 * refuses writes the role is not allowed to make, like a server would.
 */
export function PreviewTagBootstrap() {
  const { role, actor } = useTagSession();
  useEffect(() => {
    tagsApi.setRole(role, actor);
  }, [role, actor]);
  return null;
}
