import { useState } from 'react';
import type { ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, CalendarDays, ChevronDown, CloudOff, ClipboardList, Home, LogOut, Moon, Plus, RefreshCw, Send, Sun, UserRound } from 'lucide-react';
import { Logo } from '@/components/Logo';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useAppContext } from '@/contexts/AppContext';
import { applyTheme, currentTheme, type Theme } from '@/lib/theme';
import { cn } from '@/lib/utils';
import { useFieldActions } from '../actions';
import { FIELD_MESSAGES, ROLE_LABEL } from '../config';
import { useSession } from '../hooks';
import { FIELD_PATHS, FIELD_TABS, fieldScreen, type FieldTab } from '../paths';
import { isSessionRole } from '../rules';
import { ImpersonationBanner } from './ImpersonationBanner';
import { RoleSwitchMenu } from './RoleSwitchMenu';

const TAB_ICON: Record<FieldTab, typeof Home> = { home: Home, tasks: ClipboardList, create: Plus, requests: Send, schedule: CalendarDays };

/** Offline state and the actions waiting in the queue. Pressing it sends them when online. */
function SyncBadge() {
  const { online, pending, syncing, syncNow } = useFieldActions();
  if (online && pending.length === 0) return null;
  const label = pending.length > 0 ? `${FIELD_MESSAGES.pendingSync} (${pending.length})` : 'Offline';
  return (
    <button
      type="button"
      onClick={() => void syncNow()}
      disabled={!online || syncing}
      aria-label={online ? `${label}. Kirim sekarang` : `${label}. ${FIELD_MESSAGES.offline}`}
      className="flex h-11 shrink-0 items-center gap-1.5 rounded-md px-1 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary"
    >
      <span className="inline-flex items-center gap-1 rounded-[6px] border border-status-warning-border bg-status-warning-tint px-1.5 py-0.5 text-xs font-medium text-status-warning">
        {syncing ? <RefreshCw className="size-3 shrink-0 animate-spin" strokeWidth={1.5} /> : <CloudOff className="size-3 shrink-0" strokeWidth={1.5} />}
        {label}
      </span>
    </button>
  );
}

/** Account menu of the field app: the user, the role switch for Admin, the theme and log out. */
function FieldAccountMenu() {
  const navigate = useNavigate();
  const { setAccountLabel } = useAppContext();
  const { actualUser, role } = useSession();
  const [theme, setTheme] = useState<Theme>(currentTheme);
  const initial = (actualUser?.name ?? 'F').charAt(0).toUpperCase();
  const switchTheme = (next: Theme) => {
    applyTheme(next);
    setTheme(next);
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Menu akun"
        className="flex h-11 shrink-0 cursor-pointer select-none items-center gap-1 rounded-md px-1 hover:bg-muted focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary"
      >
        <span className="flex size-8 items-center justify-center rounded-full bg-accent text-xs font-semibold text-foreground">{initial}</span>
        <ChevronDown className="size-3 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64 border border-border bg-popover text-popover-foreground">
        <div className="border-b border-border px-2 py-1.5">
          <div className="text-xs font-semibold">{actualUser?.name ?? 'Field'}</div>
          <div className="text-xs text-muted-foreground">Role aktif: {isSessionRole(role) ? ROLE_LABEL[role] : role}</div>
        </div>
        <DropdownMenuGroup>
          <DropdownMenuItem onClick={() => navigate(FIELD_PATHS.profile)} className="min-h-11 cursor-pointer gap-2 text-xs">
            <UserRound className="size-4" strokeWidth={1.5} />
            Profil
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <RoleSwitchMenu />
        <DropdownMenuGroup>
          <DropdownMenuItem onClick={() => switchTheme(theme === 'dark' ? 'light' : 'dark')} className="min-h-11 cursor-pointer gap-2 text-xs">
            {theme === 'dark' ? <Sun className="size-4" strokeWidth={1.5} /> : <Moon className="size-4" strokeWidth={1.5} />}
            {theme === 'dark' ? 'Tema terang' : 'Tema gelap'}
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem
            onClick={() => {
              setAccountLabel(null);
              navigate('/signin');
            }}
            className="min-h-11 cursor-pointer gap-2 text-xs text-destructive focus:text-destructive"
          >
            <LogOut className="size-4" strokeWidth={1.5} />
            Log out
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * Shell of the field app: at most 480 px wide in the middle of a desktop screen, full width on a
 * phone. The banner while viewed as another role, a header with the screen, site and team, and a
 * bottom bar of five items with 44 px targets.
 */
export function FieldShell({ children }: { children: ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { selectedSite } = useAppContext();
  const { team } = useSession();
  const screen = fieldScreen(location.pathname);

  return (
    <div className="flex h-[100dvh] w-full justify-center bg-muted text-foreground">
      <div className="flex h-full w-full max-w-[480px] flex-col border-x border-border bg-background">
        <ImpersonationBanner touch />
        <header className="flex h-16 shrink-0 items-center gap-1 border-b border-border bg-card px-2">
          {screen.back ? (
            <button
              type="button"
              onClick={() => navigate(screen.back!)}
              aria-label="Kembali"
              className="flex size-11 shrink-0 items-center justify-center rounded-lg text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary"
            >
              <ArrowLeft className="size-5" strokeWidth={1.5} />
            </button>
          ) : (
            <span className="flex size-11 shrink-0 items-center justify-center text-foreground">
              <Logo className="h-5 w-auto" markOnly mono />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <h1 className="type-18 truncate font-semibold text-foreground">{screen.title}</h1>
            <p className="truncate text-xs text-muted-foreground">
              {selectedSite}
              {team ? ` · ${team}` : ''}
            </p>
          </div>
          <SyncBadge />
          <FieldAccountMenu />
        </header>
        <main className="min-h-0 flex-1 overflow-y-auto px-4 pb-6 pt-4">{children}</main>
        <nav aria-label="Navigasi Field Team" className="grid shrink-0 grid-cols-5 border-t border-border bg-card px-1 pb-[env(safe-area-inset-bottom)]">
          {FIELD_TABS.map((tab) => {
            const Icon = TAB_ICON[tab.id];
            const active = screen.tab === tab.id;
            if (tab.id === 'create') {
              return (
                <Link key={tab.id} to={tab.to} aria-current={active ? 'page' : undefined} className="flex flex-col items-center justify-center gap-0.5 py-1.5 focus-visible:outline-none">
                  <span className={cn('flex size-11 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-xs', active && 'ring-2 ring-ring')}>
                    <Icon className="size-5" strokeWidth={2} />
                  </span>
                  <span className={cn('text-xs', active ? 'font-semibold text-foreground' : 'text-muted-foreground')}>{tab.label}</span>
                </Link>
              );
            }
            return (
              <Link
                key={tab.id}
                to={tab.to}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex min-h-14 flex-col items-center justify-center gap-1 rounded-lg py-1.5 text-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary',
                  active ? 'font-semibold text-foreground' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <Icon className="size-5" strokeWidth={1.5} />
                {tab.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
