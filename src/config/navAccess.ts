import { canManageSites } from '@/features/sites/rules';
import { can } from '@/features/tags/rules';
import type { UserRole } from '@/lib/permissions';

/** Whether a role may see a navigation item that carries a permission. */
export function canSeeNavItem(permission: string | undefined, role: UserRole): boolean {
  if (permission === 'sites') return canManageSites(role);
  if (permission === 'tag-management') return can(role, 'tagmanagement.view');
  return true;
}
