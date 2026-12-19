import { useNavigate } from 'react-router-dom';
import { Eye, Undo2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { FIELD_MESSAGES, ROLE_LABEL } from '../config';
import { useSession } from '../hooks';
import { isSessionRole, landingPathFor } from '../rules';

/**
 * Banner shown while an Admin views the system as another role, with the one way back. It stays at
 * the top of both shells for as long as the other role is in use.
 */
export function ImpersonationBanner({ touch = false }: { touch?: boolean }) {
  const navigate = useNavigate();
  const { impersonating, role, actualUser, resetRole } = useSession();
  if (!impersonating || !actualUser) return null;
  const viewed = isSessionRole(role) ? ROLE_LABEL[role] : role;
  const own = isSessionRole(actualUser.role) ? ROLE_LABEL[actualUser.role] : actualUser.role;
  const back = () => {
    resetRole();
    navigate(landingPathFor(actualUser.role));
  };
  return (
    <div role="status" className="print-hidden flex shrink-0 items-center justify-between gap-3 border-b border-status-info-border bg-status-info-tint px-4 py-1.5 text-xs text-foreground">
      <span className="flex min-w-0 items-center gap-2">
        <Eye className="size-3.5 shrink-0 text-status-info" strokeWidth={1.5} />
        <span className="truncate">
          Mode <span className="font-semibold">{viewed}</span>, dilihat sebagai {own}
        </span>
      </span>
      <Button size="sm" variant="outline" onClick={back} className={cn('shrink-0 gap-1.5 bg-card text-xs', touch ? 'h-11 px-4' : 'h-7 px-2.5')}>
        <Undo2 className="size-3.5 shrink-0" strokeWidth={1.5} />
        {FIELD_MESSAGES.backToAdmin}
      </Button>
    </div>
  );
}
