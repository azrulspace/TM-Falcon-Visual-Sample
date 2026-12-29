import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, ChevronDown, CloudOff, ClipboardList, History, Home, LogOut, MapIcon, Moon, Plus, RefreshCw, Sun, UserRound } from 'lucide-react';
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
import { CreateSheet } from '../CreateOptions';
import { useSession } from '../hooks';
import { FIELD_PATHS, FIELD_TABS, fieldScreen, type FieldTab } from '../paths';
import { isSessionRole } from '../rules';
import { ImpersonationBanner } from './ImpersonationBanner';
import { RoleSwitchMenu } from './RoleSwitchMenu';

const TAB_ICON: Record<FieldTab, typeof Home> = { home: Home, tasks: ClipboardList, create: Plus, map: MapIcon, activity: History };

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
      aria-label={online ? `${label}. Send now` : `${label}. ${FIELD_MESSAGES.offline}`}
      className="flex h-11 shrink-0 items-center gap-1.5 rounded-md px-1 focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary"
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
    <DropdownMenu onOpenChange={(open) => open && setTheme(currentTheme())}>
      <DropdownMenuTrigger
        aria-label="Account menu"
        className="flex h-11 shrink-0 cursor-pointer select-none items-center gap-1 rounded-md px-1 hover:bg-muted focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary"
      >
        <span className="flex size-8 items-center justify-center rounded-full bg-accent text-xs font-semibold text-foreground">{initial}</span>
        <ChevronDown className="size-3 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64 border border-border bg-popover text-popover-foreground">
        <div className="border-b border-border px-2 py-1.5">
          <div className="text-xs font-semibold">{actualUser?.name ?? 'Field'}</div>
          <div className="text-xs text-muted-foreground">Active role: {isSessionRole(role) ? ROLE_LABEL[role] : role}</div>
        </div>
        <DropdownMenuGroup>
          <DropdownMenuItem onClick={() => navigate(FIELD_PATHS.profile)} className="min-h-11 cursor-pointer gap-2 text-xs">
            <UserRound className="size-4" strokeWidth={1.5} />
            Profile
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <RoleSwitchMenu />
        <DropdownMenuGroup>
          <DropdownMenuItem onClick={() => switchTheme(theme === 'dark' ? 'light' : 'dark')} className="min-h-11 cursor-pointer gap-2 text-xs">
            {theme === 'dark' ? <Sun className="size-4" strokeWidth={1.5} /> : <Moon className="size-4" strokeWidth={1.5} />}
            {theme === 'dark' ? 'Light theme' : 'Dark theme'}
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

/** One item of the field navigation: a bottom bar cell on a phone, a rail cell on a tablet. */
function NavItem({ tab, active, rail, onCreate }: { tab: (typeof FIELD_TABS)[number]; active: boolean; rail: boolean; onCreate: () => void }) {
  const Icon = TAB_ICON[tab.id];
  if (tab.id === 'create') {
    return (
      <button type="button" onClick={onCreate} aria-haspopup="dialog" className={cn('group flex cursor-pointer flex-col items-center justify-center gap-0.5 focus-visible:outline-hidden', rail ? 'py-2' : 'py-1.5')}>
        <span className={cn('flex size-11 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-xs group-focus-visible:ring-2 group-focus-visible:ring-ring', active && 'ring-2 ring-ring')}>
          <Icon className="size-5" strokeWidth={2} />
        </span>
        <span className={cn('text-xs', active ? 'font-semibold text-foreground' : 'text-muted-foreground')}>{tab.label}</span>
      </button>
    );
  }
  return (
    <Link
      to={tab.to}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'flex min-h-14 flex-col items-center justify-center gap-1 rounded-lg py-1.5 text-xs focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary',
        rail && 'min-h-16 w-full',
        active ? 'font-semibold text-foreground' : 'text-muted-foreground hover:text-foreground',
        rail && active && 'bg-muted',
      )}
    >
      <Icon className="size-5" strokeWidth={1.5} />
      {tab.label}
    </Link>
  );
}

const CONTENT_WIDTH = { list: 'md:max-w-5xl', detail: 'md:max-w-2xl', form: 'md:max-w-2xl', map: '' } as const;

/**
 * Shell of the field app. Phone (below 768 px): one column at most 480 px wide, header on top and a
 * bottom bar of five items. Tablet (768 px and wider, portrait or landscape): the same five items in
 * a rail on the left and a wider content area, so lists and Home use two columns. A form hides the
 * bottom bar on a phone, because its own action bar sits there. The + opens the create menu. The
 * banner while viewed as another role stays on top. Every target is at least 44 px.
 */
export function FieldShell({ children }: { children: ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { selectedSite } = useAppContext();
  const { team } = useSession();
  const [creating, setCreating] = useState(false);
  const main = useRef<HTMLElement>(null);
  const screen = fieldScreen(location.pathname);
  // Every screen starts at its top; the scroll area itself stays mounted.
  useEffect(() => {
    main.current?.scrollTo({ top: 0 });
  }, [location.pathname]);
  // Back returns to the screen the person came from, and has a fixed target when a link opened this one.
  const back = () => (location.key === 'default' ? navigate(screen.back!, { replace: true }) : navigate(-1));
  const nav = (rail: boolean) => FIELD_TABS.map((tab) => <NavItem key={tab.id} tab={tab} active={screen.tab === tab.id} rail={rail} onCreate={() => setCreating(true)} />);

  return (
    <div className="flex h-[100dvh] w-full justify-center bg-muted text-foreground">
      <div className="flex h-full w-full max-w-[480px] flex-col border-x border-border bg-background md:max-w-none md:border-x-0">
        <ImpersonationBanner touch />
        <div className="flex min-h-0 flex-1">
          <nav aria-label="Field Team navigation" className="hidden w-24 shrink-0 flex-col items-center gap-1 border-r border-border bg-card px-2 py-3 md:flex">
            <span className="mb-2 flex size-11 items-center justify-center text-foreground">
              <Logo className="h-5 w-auto" markOnly mono />
            </span>
            {nav(true)}
          </nav>
          <div className="flex min-w-0 flex-1 flex-col">
            <header className="flex h-16 shrink-0 items-center gap-1 border-b border-border bg-card px-2 md:px-4">
              {screen.back ? (
                <button
                  type="button"
                  onClick={back}
                  aria-label="Back"
                  className="flex size-11 shrink-0 items-center justify-center rounded-lg text-foreground hover:bg-muted focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary"
                >
                  <ArrowLeft className="size-5" strokeWidth={1.5} />
                </button>
              ) : (
                <span className="flex size-11 shrink-0 items-center justify-center text-foreground md:hidden">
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
            {screen.layout === 'map' ? (
              <main ref={main} className="relative flex min-h-0 flex-1 flex-col">
                {children}
              </main>
            ) : (
              <main ref={main} className={cn('flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pt-4 md:px-6 md:pt-5', screen.layout !== 'form' && 'pb-6')}>
                <div className={cn('mx-auto flex w-full flex-1 flex-col', CONTENT_WIDTH[screen.layout])}>{children}</div>
              </main>
            )}
          </div>
        </div>
        {screen.layout !== 'form' && (
          <nav aria-label="Field Team navigation" className="grid shrink-0 grid-cols-5 border-t border-border bg-card px-1 pb-[env(safe-area-inset-bottom)] md:hidden">
            {nav(false)}
          </nav>
        )}
      </div>
      <CreateSheet open={creating} onOpenChange={setCreating} />
    </div>
  );
}
