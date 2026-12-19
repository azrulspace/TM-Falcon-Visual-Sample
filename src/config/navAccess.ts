import { canManageSites } from '@/features/sites/rules';
import { can } from '@/features/tags/rules';
import type { UserRole } from '@/lib/permissions';
import { canViewThreat, isThreatId } from '@/features/threats/rules';
import { canOpenAdministration } from '@/features/field/rules';

/** Whether a role may see a navigation item that carries a permission. */
export function canSeeNavItem(permission: string | undefined, role: UserRole): boolean {
  if (permission === 'administration') return canOpenAdministration(role);
  if (permission === 'sites') return canManageSites(role);
  if (permission === 'tag-management') return can(role, 'tagmanagement.view');
  if (permission?.startsWith('threat:')) {
    const threatId = permission.slice('threat:'.length);
    return isThreatId(threatId) && canViewThreat(role, threatId);
  }
  return true;
}
