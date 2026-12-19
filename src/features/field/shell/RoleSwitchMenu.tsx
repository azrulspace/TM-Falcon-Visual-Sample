import { useNavigate } from 'react-router-dom';
import { Check } from 'lucide-react';
import { DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { FIELD_MESSAGES, ROLE_OPTIONS } from '../config';
import { useSession } from '../hooks';
import { landingPathFor } from '../rules';

/**
 * "View the system as" group of the account menu: Admin, Operator and Field Team. Only a user who may
 * switch role sees it. A switch keeps the page loaded and opens the start page of the role.
 */
export function RoleSwitchMenu() {
  const navigate = useNavigate();
  const { actualUser, role, setViewAsRole } = useSession();
  if (!actualUser?.canSwitchRole) return null;
  return (
    <>
      <DropdownMenuGroup>
        <DropdownMenuLabel className="text-xs text-muted-foreground">Lihat sistem sebagai</DropdownMenuLabel>
        {ROLE_OPTIONS.map((option) => {
          const active = option.role === role;
          return (
            <DropdownMenuItem
              key={option.role}
              onClick={() => {
                if (active) return;
                setViewAsRole(option.role);
                navigate(landingPathFor(option.role));
              }}
              className="cursor-pointer items-start gap-2 text-xs"
            >
              <span className="flex size-4 shrink-0 items-center justify-center pt-0.5">{active && <Check className="size-3.5 text-foreground" strokeWidth={1.5} />}</span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5 font-medium text-foreground">
                  {option.label}
                  {option.isNew && <span className="rounded-[6px] border border-status-info-border bg-status-info-tint px-1.5 text-xs font-semibold text-status-info">Baru</span>}
                </span>
                <span className="block text-muted-foreground">{option.description}</span>
              </span>
            </DropdownMenuItem>
          );
        })}
        <p className="px-2 pb-1.5 pt-1 text-xs text-muted-foreground">{FIELD_MESSAGES.switchNote}</p>
      </DropdownMenuGroup>
      <DropdownMenuSeparator />
    </>
  );
}
