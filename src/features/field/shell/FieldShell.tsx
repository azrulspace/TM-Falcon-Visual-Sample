import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, CloudOff, ListChecks, LogOut, Moon, Navigation, Plus, SendHorizontal, Sun, UserRound } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useAppContext } from '@/contexts/AppContext';
import { applyTheme, currentTheme, themeChosen, type Theme } from '@/lib/theme';
import { cn } from '@/lib/utils';
import { useFieldActions } from '../actions';
import { ROLE_LABEL } from '../config';
import { useSession, useTasks } from '../hooks';
import { JobsControls, JobsList, JobsProvider, useJobs } from '../jobs';
import { useWideField } from '../media';
import { FIELD_PATHS, FIELD_TABS, fieldScreen, type FieldTab } from '../paths';
import { directionsUrl, placeParts } from '../place';
import { isSessionRole } from '../rules';
import { ImpersonationBanner } from './ImpersonationBanner';
import { ReportCameraProvider } from './reportCamera';
import { RoleSwitchMenu } from './RoleSwitchMenu';

const TAB_ICON: Record<FieldTab, typeof Plus> = { jobs: ListChecks, new: Plus, sent: SendHorizontal };

/** Whether everything reached Falcon. Opens Sent, which says what still waits. */
function SyncState({ short = false }: { /** Icon and number only, beside a long title. */ short?: boolean }) {
  const { online, pending } = useFieldActions();
  const waits = pending.length > 0 || !online;
  const text = pending.length ? `${pending.length} waiting to send` : online ? 'All sent' : 'No signal';
  return (
    <Link to={FIELD_PATHS.activity} aria-label={short ? text : undefined} className={cn('-mx-1 -my-2 inline-flex min-h-11 items-center gap-1.5 rounded-md px-1 text-sm font-medium focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary', waits ? 'text-status-warning' : 'text-status-online')}>
      {waits ? <CloudOff className="size-4 shrink-0" /> : <CheckCircle2 className="size-4 shrink-0" />}
      {short ? pending.length || null : text}
    </Link>
  );
}

/** Account menu of the field app: the user, the role switch for Admin, the theme and log out. */
function FieldAccountMenu() {
  const navigate = useNavigate();
  const { setAccountLabel, selectedSite } = useAppContext();
  const { actualUser, role, team } = useSession();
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
        className="flex h-11 shrink-0 cursor-pointer select-none items-center justify-center gap-1 rounded-md px-1 hover:bg-muted focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary"
      >
        <span className="flex size-9 items-center justify-center rounded-full bg-accent text-sm font-semibold text-foreground">{initial}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64 border border-border bg-popover text-popover-foreground">
        <div className="border-b border-border px-2 py-1.5">
          <div className="text-sm font-semibold">{actualUser?.name ?? 'Field'}</div>
          <div className="text-sm text-muted-foreground">{team ?? (isSessionRole(role) ? ROLE_LABEL[role] : role)}</div>
          <div className="text-sm text-muted-foreground">{selectedSite}</div>
        </div>
        <DropdownMenuGroup>
          <DropdownMenuItem onClick={() => navigate(FIELD_PATHS.profile)} className="min-h-11 cursor-pointer gap-2 text-sm">
            <UserRound className="size-4" strokeWidth={1.5} />
            Profile
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <RoleSwitchMenu />
        <DropdownMenuGroup>
          <DropdownMenuItem onClick={() => switchTheme(theme === 'dark' ? 'light' : 'dark')} className="min-h-11 cursor-pointer gap-2 text-sm">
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
            className="min-h-11 cursor-pointer gap-2 text-sm text-destructive focus:text-destructive"
          >
            <LogOut className="size-4" strokeWidth={1.5} />
            Log out
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** The three places of the app, side by side under the thumb. */
function FieldNav({ active, className }: { active: FieldTab | null; className?: string }) {
  return (
    <nav aria-label="Field Team navigation" className={cn('grid shrink-0 grid-cols-3 items-center border-t border-border-strong bg-card px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2', className)}>
      {FIELD_TABS.map((tab) => {
        const Icon = TAB_ICON[tab.id];
        const on = active === tab.id;
        const main = tab.id === 'new';
        return (
          <Link
            key={tab.id}
            to={tab.to}
            aria-current={on ? 'page' : undefined}
            className={cn(
              'flex min-h-14 items-center justify-center gap-2 text-sm font-semibold focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring',
              main ? 'type-16 rounded-full bg-foreground text-card' : 'flex-col gap-1 rounded-lg',
              !main && (on ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'),
            )}
          >
            <Icon className="size-6" strokeWidth={on || main ? 2 : 1.5} />
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}

const TITLE = 'type-28 font-bold leading-tight tracking-tight';
const ICON_BUTTON = 'flex size-12 shrink-0 items-center justify-center rounded-lg text-foreground hover:bg-muted focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring';

/** The column of a screen. A form is a sheet of its own on a wide screen; the others use the full width. */
const COLUMN = {
  list: '',
  job: 'px-4 md:px-6',
  detail: 'mx-auto max-w-2xl px-4 pb-6 pt-4 md:px-6 md:pt-6 lg:mx-0',
  form: 'mx-auto max-w-2xl px-4 pt-4 md:border-x md:border-border md:px-6 md:pt-6 lg:mx-0 lg:border-l-0',
} as const;

/**
 * Shell of the field app. Phone and upright tablet: one column, with Jobs, New and Sent at the
 * bottom. A job or a form hides that bar, because its own button sits there. From 1024 px (a tablet on
 * its side, a laptop) the jobs stay in a panel on the left and the map or the work opens beside them.
 */
export function FieldShell({ children }: { children: ReactNode }) {
  return (
    <JobsProvider>
      <ReportCameraProvider>
        <Frame>{children}</Frame>
      </ReportCameraProvider>
    </JobsProvider>
  );
}

function Frame({ children }: { children: ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { team, impersonating } = useSession();
  const { view, filter } = useJobs();
  const wide = useWideField();
  const { online, pending } = useFieldActions();
  const tasks = useTasks(team);
  const main = useRef<HTMLElement>(null);
  const screen = fieldScreen(location.pathname);
  const task = tasks.find((item) => item.id === screen.taskId);
  const title = task?.place && !/\/(install|inspect)$/.test(location.pathname) ? placeParts(task.place).title : screen.title;
  const home = screen.layout === 'list' && screen.tab === 'jobs';
  const map = screen.layout === 'map' || (home && (wide || (view === 'map' && filter !== 'done')));
  const ownBar = screen.layout === 'form' || screen.layout === 'job';
  // Every screen starts at its top; the scroll area itself stays mounted.
  useEffect(() => {
    main.current?.scrollTo({ top: 0 });
  }, [location.pathname]);
  // Outdoors light is easier to read. index.html does the same when the app opens here directly.
  useEffect(() => {
    if (!impersonating && !themeChosen()) applyTheme('light', false);
    // Only when the app opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Back returns to the screen the person came from, and has a fixed target when a link opened this one.
  const back = () => (location.key === 'default' ? navigate(screen.back!, { replace: true }) : navigate(-1));

  return (
    <div className="flex h-[100dvh] w-full flex-col bg-background text-foreground">
      <ImpersonationBanner touch />
      <div className="flex min-h-0 flex-1">
        {wide && (
          <aside aria-label="Jobs" className="flex w-96 shrink-0 flex-col border-r border-border-strong bg-card">
            <div className="flex items-center justify-between gap-2 px-4 pb-3 pt-4">
              <div>
                {home ? <h1 className={TITLE}>Jobs</h1> : <p className={TITLE}>Jobs</p>}
                <SyncState />
              </div>
              <FieldAccountMenu />
            </div>
            <JobsControls wide />
            <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
              <JobsList currentId={screen.taskId} />
            </div>
            <FieldNav active={screen.tab} />
          </aside>
        )}
        <div className="flex min-w-0 flex-1 flex-col">
          {screen.back ? (
            <header className="flex h-16 shrink-0 items-center gap-1 border-b border-border-strong bg-card px-2 md:px-4">
              <button type="button" onClick={back} aria-label="Back" className={ICON_BUTTON}>
                <ArrowLeft className="size-6" />
              </button>
              <h1 className="type-20 min-w-0 flex-1 truncate font-bold tracking-tight">{title}</h1>
              {(pending.length > 0 || !online) && (
                <span className="px-1 lg:hidden">
                  <SyncState short />
                </span>
              )}
              {task?.place && task.status !== 'done' && (
                <a href={directionsUrl(task.place)} target="_blank" rel="noreferrer" aria-label="Directions" className={ICON_BUTTON}>
                  <Navigation className="size-6" strokeWidth={1.5} />
                </a>
              )}
            </header>
          ) : (
            <header className={cn('flex shrink-0 items-center justify-between gap-2 px-4 pb-2 pt-4 md:px-6', home && 'lg:hidden')}>
              <div>
                <h1 className={TITLE}>{title}</h1>
                <span className="lg:hidden">
                  <SyncState />
                </span>
              </div>
              <span className="lg:hidden">
                <FieldAccountMenu />
              </span>
            </header>
          )}
          {map ? (
            <main ref={main} className="relative flex min-h-0 flex-1 flex-col">
              {children}
            </main>
          ) : (
            <main ref={main} className="flex min-h-0 flex-1 flex-col overflow-y-auto">
              <div className={cn('flex w-full flex-1 flex-col', COLUMN[screen.layout as keyof typeof COLUMN])}>{children}</div>
            </main>
          )}
          {!ownBar && <FieldNav active={screen.tab} className="lg:hidden" />}
        </div>
      </div>
    </div>
  );
}
