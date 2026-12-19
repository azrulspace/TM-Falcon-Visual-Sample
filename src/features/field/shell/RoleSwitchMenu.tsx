import { useNavigate } from 'react-router-dom';
import { Check } from 'lucide-react';
import { DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { FIELD_MESSAGES, ROLE_OPTIONS } from '../config';
import { useSession } from '../hooks';
import { FIELD_TEAMS, landingPathFor } from '../rules';

/**
 * "View the system as" group of the account menu: Admin, Operator and Field Team. Only a user who may
 * switch role sees it. A switch keeps the page loaded and opens the start page of the role.
 */
export function RoleSwitchMenu() {
  const navigate = useNavigate();
  const { actualUser, role, team, setViewAsRole } = useSession();
  if (!actualUser?.canSwitchRole) return null;
  return (
    <>
      <DropdownMenuGroup>
        <DropdownMenuLabel className="text-xs text-muted-foreground">Lihat sistem sebagai</DropdownMenuLabel>
        {ROLE_OPTIONS.map((option) => {
          const active = option.role === role;
          const item = (
            <DropdownMenuItem
              key={option.role}
              onClick={() => {
                if (active && option.role !== 'Field') return;
                setViewAsRole(option.role, option.role === 'Field' ? (team ?? FIELD_TEAMS[0]) : null);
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
          if (option.role !== 'Field') return item;
          // Field Team opens as one team, so the field app shows that team's tasks and schedule.
          return [
            item,
            ...FIELD_TEAMS.map((name) => {
              const current = active && team === name;
              return (
                <DropdownMenuItem
                  key={name}
                  onClick={() => {
                    if (current) return;
                    setViewAsRole('Field', name);
                    navigate(landingPathFor('Field'));
                  }}
                  className="cursor-pointer gap-2 pl-8 text-xs"
                >
                  <span className="flex size-4 shrink-0 items-center justify-center">{current && <Check className="size-3.5 text-foreground" strokeWidth={1.5} />}</span>
                  <span className="text-foreground">Sebagai {name}</span>
                </DropdownMenuItem>
              );
            }),
          ];
        })}
        <p className="px-2 pb-1.5 pt-1 text-xs text-muted-foreground">{FIELD_MESSAGES.switchNote}</p>
      </DropdownMenuGroup>
      <DropdownMenuSeparator />
    </>
  );
}
