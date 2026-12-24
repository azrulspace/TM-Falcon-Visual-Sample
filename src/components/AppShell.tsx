import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import {
  LogOut,
  Moon,
  Sun,
  PanelLeft,
  ChevronRight,
  ChevronDown,
  Laptop,
  Tablet,
  Sparkles,
  MapPin,
  Search,
  Check,
  Pause,
  Play,
} from 'lucide-react';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';

import { useAppContext } from '../contexts/AppContext';
import { useUiMode } from '@/hooks/useUiMode';
import { useOverview } from '@/contexts/OverviewContext';
import { formatId } from '@/lib/utils';
import { Logo } from './Logo';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { GlobalSearchCommand } from './GlobalSearchCommand';
import { navigationConfig, type NavItem } from '@/config/navigation';
import { getRoleFromAccountLabel } from '@/lib/permissions';
import { canSeeNavItem } from '@/config/navAccess';
import { applyTheme, currentTheme } from '@/lib/theme';
import { ROLE_LABEL } from '@/features/field/config';
import { canOpenAdministration, isSessionRole } from '@/features/field/rules';
import { ImpersonationBanner } from '@/features/field/shell/ImpersonationBanner';
import { RoleSwitchMenu } from '@/features/field/shell/RoleSwitchMenu';
import { pageTitle } from '@/config/pageTitle';
import { useEvents } from '@/contexts/EventsContext';
import { useCases } from '@/contexts/CasesContext';
import { findEventByRouteId } from '@/data/events';
import { canThreat, isThreatId, threatById, threatPage, threatSection } from '@/features/threats/rules';
import type { ThreatId } from '@/features/threats/types';
import { useSites } from '@/features/sites/hooks';
import { useAssets } from '@/contexts/AssetsContext';
import { isRegisterPath } from '@/features/assets/paths';
import { assetsPreview, useAssetsSnapshot } from '@/features/assets/store';
import { sitesPreview } from '@/features/sites/store';
import { tagsPreview } from '@/features/tags/store';
import { PrototypeToolsSheet } from '@/features/tags/PrototypeToolsSheet';
import { TagEventsDialog } from '@/features/tags/TagEventsDialog';
import { OVERVIEW_Z_INDEX } from './overview/overviewLayers';

const RAIL_TOOLTIP = 'z-50 rounded-md border border-border bg-popover px-2.5 py-1 text-xs font-medium text-popover-foreground';

export const AppShell = ({ children }: { children: React.ReactNode }) => {
  const {
    accountLabel,
    actualAccountLabel,
    actualUser,
    setAccountLabel,
    previewClipStatus,
    setPreviewClipStatus,
    selectedSite,
    setSelectedSite,
    previewDataMode,
    setPreviewDataMode,
  } = useAppContext();
  const { modeSetting, setModeSetting, resolvedMode, orientation, viewportWidth } = useUiMode();
  const location = useLocation();
  const navigate = useNavigate();
  const { sites } = useSites();

  const role = getRoleFromAccountLabel(accountLabel);
  const roleName = isSessionRole(role) ? ROLE_LABEL[role] : role;
  const { events: navEvents } = useEvents();
  const { cases: navCases } = useCases();
  // Threat items show how many of their events are not acknowledged yet (only events the role may see).
  const threatBadges = useMemo(() => {
    const counts: Partial<Record<ThreatId, number>> = {};
    for (const event of navEvents) if (event.threatId && event.state === 'New' && canThreat(role, event.threatId, 'events.view')) counts[event.threatId] = (counts[event.threatId] ?? 0) + 1;
    return counts;
  }, [navEvents, role]);
  const visibleNavigation = useMemo(
    () =>
      navigationConfig
        .map((section) => ({
          ...section,
          items: section.items
            .filter((item) => !item.searchOnly && canSeeNavItem(item.permission, role))
            .map((item) => ({
              ...item,
              badge: item.threatId ? threatBadges[item.threatId] || undefined : item.badge,
              children: item.children?.filter((child) => canSeeNavItem(child.permission, role)),
            })),
        }))
        .filter((section) => section.items.length > 0),
    [role, threatBadges],
  );
  // An event or case detail highlights the threat it belongs to.
  const recordThreat = useMemo<ThreatId | null>(() => {
    const [, root, id] = location.pathname.split('/');
    if (root === 'events' && id) return findEventByRouteId(navEvents, decodeURIComponent(id))?.threatId ?? null;
    if (root === 'cases' && id) return navCases.find((item) => item.id === decodeURIComponent(id))?.threatId ?? null;
    return null;
  }, [location.pathname, navEvents, navCases]);
  const isNavItemActive = (item: NavItem) =>
    (item.activePrefixes ?? [item.route]).some((prefix) => location.pathname === prefix || location.pathname.startsWith(`${prefix}/`)) ||
    (Boolean(item.threatId) && item.threatId === recordThreat);

  // The header names the page: the sidebar item on lists, the record code on record pages.
  const register = useAssetsSnapshot();
  const section = navigationConfig.flatMap((group) => group.items).find(isNavItemActive)?.label ?? 'Falcon';
  const header = pageTitle(location.pathname, {
    section,
    name: (kind, id) =>
      kind === 'event'
        ? findEventByRouteId(navEvents, id)?.id
        : kind === 'asset'
          ? register.assetById.get(id)?.code
          : kind === 'cable'
            ? register.cableById.get(id)?.code
            : kind === 'roller'
              ? register.protections.find((item) => item.id === id)?.code
              : sites.find((item) => item.id === id)?.name,
  });

  // The header picker lists the same sites as the asset screens, so renames show at once.
  const { sites: assetSites } = useAssets();
  const locations = useMemo(() => assetSites.map((site) => site.name), [assetSites]);

  const isOverview = location.pathname === '/overview';
  const isAssetMaps = location.pathname === '/assets/maps';
  const isFullBleedMap = isOverview || isAssetMaps;

  // Mobile navigation drawer (< 1024px)
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Desktop rail vs expanded (>= 1024px)
  // Default to 56px collapsed rail on other pages
  const [sidebarMinimized, setSidebarMinimized] = useState<boolean>(() => {
    const saved = localStorage.getItem('falcon_sidebar_minimized');
    if (saved !== null) return saved === 'true';
    return true;
  });

  // Persist open collapsible groups in expanded sidebar
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem('falcon_nav_open_groups');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  // Collapsed rail hover/click flyout panel state
  const [activeFlyoutItem, setActiveFlyoutItem] = useState<{
    item: NavItem;
    top: number;
  } | null>(null);
  const flyoutCloseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [theme, setTheme] = useState(currentTheme);
  const [searchOpen, setSearchOpen] = useState(false);
  const [prototypeToolsOpen, setPrototypeToolsOpen] = useState(false);
  const overview = useOverview();

  const toggleTheme = useCallback(() => {
    const next = theme === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    setTheme(next);
  }, [theme]);

  // Keyboard shortcut '/' to trigger global search and Shift+T for theme
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) return;
      if (e.key === '/') {
        e.preventDefault();
        setSearchOpen(true);
      } else if (e.shiftKey && (e.key === 'T' || e.key === 't')) {
        e.preventDefault();
        toggleTheme();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [toggleTheme]);

  const handleToggleSidebar = () => {
    const next = !sidebarMinimized;
    setSidebarMinimized(next);
    localStorage.setItem('falcon_sidebar_minimized', String(next));
    setActiveFlyoutItem(null);
  };

  const toggleGroup = (id: string) => {
    setOpenGroups((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      localStorage.setItem('falcon_nav_open_groups', JSON.stringify(next));
      return next;
    });
  };

  const handleLogout = () => {
    setAccountLabel(null);
    navigate('/signin');
  };

  // Derive current breadcrumbs
  const breadcrumbs = useMemo(() => {
    const path = location.pathname;
    if (path === '/overview') return ['Overview'];
    if (path.startsWith('/threats/')) {
      const [, , threatId, section, page] = path.split('/');
      if (!isThreatId(threatId)) return ['Threats', 'Threat'];
      const sectionLabel = threatSection(threatId, section)?.label;
      const pageLabel = threatPage(threatId, section, page)?.label;
      return ['Threats', threatById(threatId).name, ...(sectionLabel ? [sectionLabel] : []), ...(pageLabel ? [pageLabel] : [])];
    }
    if (path.startsWith('/events/')) return ['Events', 'Event detail'];
    if (path.startsWith('/events')) return ['Events', 'All events'];
    if (path.startsWith('/risk')) return ['Risk & preventive', 'Risk overview'];
    if (path === '/assets/maps') return ['Assets and devices', 'Asset Maps'];
    if (path === '/assets/poles') return ['Assets and devices', 'Poles'];
    if (path.startsWith('/assets/poles/')) {
      const poleId = decodeURIComponent(path.split('/')[3] || '');
      return ['Assets and devices', 'Poles', poleId];
    }
    if (path.startsWith('/assets/cable-spans')) return ['Assets and devices', 'Cable spans'];
    if (path.startsWith('/assets/inventory/vendor-discovery')) return ['Assets and devices', 'Devices', 'Vendor discovery'];
    if (path.startsWith('/assets/inventory/devices/new')) return ['Assets and devices', 'Devices', 'Register device'];
    if (path.startsWith('/assets/inventory/devices')) return ['Assets and devices', 'Devices', 'Device detail'];
    if (path.startsWith('/assets/inventory') || path.startsWith('/assets/devices')) return ['Assets and devices', 'Devices'];
    if (path === '/cases') return ['Cases', 'All cases'];
    if (path.startsWith('/cases/')) {
      const caseId = path.split('/')[2];
      return ['Cases', formatId(caseId)];
    }
    if (path.startsWith('/planned/cases')) return ['Events', 'Cases'];
    if (path.startsWith('/planned/work-queue')) return ['Risk', 'Work queue'];
    if (path.startsWith('/planned/devices')) return ['Assets', 'Device health'];
    if (path.startsWith('/planned/fleet')) return ['Assets', 'Infrastructure health'];
    if (path.startsWith('/predictive')) {
      const threatId = path.split('/')[2];
      return isThreatId(threatId) ? ['Threats', threatById(threatId).name, 'Predictive'] : ['Predictive'];
    }
    if (path === '/live' || path.startsWith('/live/')) {
      const parts = path.split('/');
      if (parts[2] === 'single') {
        const id = parts[3];
        return id ? ['Live view', decodeURIComponent(id)] : ['Live view'];
      }
      if (parts[2] === 'monitor') {
        return ['Live view', 'Monitor'];
      }
      const deviceId = parts[2];
      return deviceId ? ['Live view', decodeURIComponent(deviceId)] : ['Live view'];
    }
    if (path === '/settings/sites') return ['Settings', 'Sites'];
    if (path === '/settings/sites/new') return ['Settings', 'Sites', 'New site'];
    if (path.startsWith('/settings/sites/')) {
      const id = decodeURIComponent(path.split('/')[3] || '');
      const site = sites.find((item) => item.id === id);
      return ['Settings', 'Sites', site ? `Edit ${site.name}` : 'Site not found'];
    }
    if (path === '/settings/tags') return ['Settings', 'Tag Management'];
    if (path.startsWith('/planned/admin')) return ['System', 'Administration'];
    return ['Dashboard', path.replace('/', '').toUpperCase()];
  }, [location.pathname, sites]);

  // Handle flyout mouse enter / leave with grace period
  const handleRailMouseEnter = (item: NavItem, event: React.MouseEvent<HTMLElement>) => {
    if (!item.children || item.children.length === 0) {
      if (flyoutCloseTimerRef.current) clearTimeout(flyoutCloseTimerRef.current);
      setActiveFlyoutItem(null);
      return;
    }
    if (flyoutCloseTimerRef.current) clearTimeout(flyoutCloseTimerRef.current);
    const rect = event.currentTarget.getBoundingClientRect();
    setActiveFlyoutItem({
      item,
      top: Math.max(8, Math.min(rect.top, window.innerHeight - 320)),
    });
  };

  const handleRailMouseLeave = () => {
    flyoutCloseTimerRef.current = setTimeout(() => {
      setActiveFlyoutItem(null);
    }, 200);
  };

  const handleFlyoutMouseEnter = () => {
    if (flyoutCloseTimerRef.current) clearTimeout(flyoutCloseTimerRef.current);
  };

  const handleFlyoutMouseLeave = () => {
    flyoutCloseTimerRef.current = setTimeout(() => {
      setActiveFlyoutItem(null);
    }, 200);
  };

  const isTablet = resolvedMode === 'tablet';
  const isTabletPortrait = isTablet && orientation === 'portrait';
  const isTabletLandscape = isTablet && orientation === 'landscape';

  // Listen to visual viewport for virtual keyboard handling
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const handleVvResize = () => {
      document.documentElement.style.setProperty('--vvh', `${vv.height}px`);
    };
    vv.addEventListener('resize', handleVvResize);
    handleVvResize();
    return () => vv.removeEventListener('resize', handleVvResize);
  }, []);

  // Tap outside to close rail flyout on touch/tablet
  useEffect(() => {
    if (!activeFlyoutItem) return;
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('.glass-panel') && !target.closest('aside')) {
        setActiveFlyoutItem(null);
      }
    };
    document.addEventListener('pointerdown', handleClickOutside);
    return () => document.removeEventListener('pointerdown', handleClickOutside);
  }, [activeFlyoutItem]);

  return (
    <TooltipProvider delay={150}>
      <div className="flex h-[100dvh] max-h-[100dvh] min-h-[100dvh] w-full overflow-hidden bg-background text-foreground print:block print:h-auto print:max-h-none print:overflow-visible">
          {/* Left Sidebar: 80px fixed labeled rail in tablet landscape, hidden in portrait, 60/264px desktop. The TM mark tops it. */}
          {!isTabletPortrait && (
            <aside
              style={{ width: isTabletLandscape ? '80px' : (sidebarMinimized ? '60px' : '264px') }}
              className="print-hidden bg-sidebar border-r border-sidebar hidden lg:flex flex-col shrink-0 h-full max-h-full transition-all duration-200 z-30 select-none relative"
              onMouseLeave={handleRailMouseLeave}
            >
              <Link
                to="/overview"
                aria-label="Falcon overview"
                className={`flex h-[60px] shrink-0 items-center border-b border-sidebar text-sidebar focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary ${sidebarMinimized || isTabletLandscape ? 'justify-center' : 'px-5'}`}
              >
                <Logo className="h-5 w-auto" markOnly mono />
              </Link>

              {/* Scrollable Nav Sections */}
              <div className="flex flex-col gap-2 px-2.5 py-4 flex-1 overflow-y-auto overflow-x-hidden">
                {visibleNavigation.map((sec) => (
                  <div key={sec.id} className="flex flex-col gap-1">
                    {!sidebarMinimized && !isTabletLandscape && sec.label && (
                      <div className="text-xs font-semibold uppercase tracking-wider text-sidebar-label px-3 mt-3 mb-1">
                        {sec.label}
                      </div>
                    )}
                    {sec.items.map((item) => {
                      const isParentActive = isNavItemActive(item);
                      const isLeafActive = isParentActive;
                      const hasChildren = item.children && item.children.length > 0;
                      const isExpanded = openGroups[item.id] !== false; // default open

                      if (isTabletLandscape) {
                        return (
                          <div
                            key={item.id}
                            className={`flex flex-col items-center justify-center h-[56px] w-full px-1 py-1 rounded-[8px] cursor-pointer text-xs font-medium transition-all relative ${
                              isLeafActive
                                ? 'bg-sidebar-active text-sidebar-active font-semibold'
                                : 'text-sidebar hover:bg-sidebar-hover hover:text-sidebar-active'
                            }`}
                            onClick={(e) => {
                              if (hasChildren) {
                                if (activeFlyoutItem?.item.id === item.id) {
                                  setActiveFlyoutItem(null);
                                } else {
                                  const rect = e.currentTarget.getBoundingClientRect();
                                  setActiveFlyoutItem({
                                    item,
                                    top: Math.max(8, Math.min(rect.top, window.innerHeight - 320)),
                                  });
                                }
                              } else {
                                setActiveFlyoutItem(null);
                                navigate(item.route);
                              }
                            }}
                          >
                            {isLeafActive && (
                              <div className="absolute left-0 top-1 bottom-1 w-0.5 bg-sidebar-ring rounded-full" />
                            )}
                            <item.icon className="size-5 shrink-0" />
                            <span className="text-xs leading-tight text-center truncate max-w-[72px] mt-0.5">
                              {item.label}
                            </span>
                            {item.badge !== undefined && (
                              <span className="absolute top-1.5 right-2 size-2 rounded-full bg-destructive" />
                            )}
                          </div>
                        );
                      }

                      return (
                        <div key={item.id} className="flex flex-col">
                          <Tooltip>
                            <TooltipTrigger
                              render={
                                <div
                                  className={`flex items-center gap-2.5 h-10 px-2.5 rounded-lg cursor-pointer text-xs font-medium transition-all relative ${
                                    sidebarMinimized ? 'justify-center' : 'justify-between'
                                  } ${
                                    isLeafActive
                                      ? 'bg-sidebar-active text-sidebar-active font-semibold'
                                      : 'text-sidebar hover:bg-sidebar-hover hover:text-sidebar-active'
                                  } focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary`}
                                  onClick={() => {
                                    if (hasChildren && !sidebarMinimized) {
                                      toggleGroup(item.id);
                                    } else {
                                      navigate(item.route);
                                    }
                                  }}
                                  onMouseEnter={(e) => {
                                    if (sidebarMinimized) handleRailMouseEnter(item, e);
                                  }}
                                  tabIndex={0}
                                  role="link"
                                  aria-current={isLeafActive ? 'page' : undefined}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      if (hasChildren && !sidebarMinimized) toggleGroup(item.id);
                                      else navigate(item.route);
                                    } else if (e.key === 'ArrowRight' && sidebarMinimized && hasChildren) {
                                      handleRailMouseEnter(item, e as any);
                                    }
                                  }}
                                >
                                  {/* Active blue accent bar on left edge */}
                                  {isLeafActive && (
                                    <div className="absolute left-0 top-1 bottom-1 w-0.5 bg-sidebar-ring rounded-full" />
                                  )}
                                  <item.icon className="size-5 shrink-0" strokeWidth={1.5} />
                                  {!sidebarMinimized && <span className="min-w-0 flex-1 truncate text-left">{item.label}</span>}
  
                                  {!sidebarMinimized && (
                                    <div className="flex items-center gap-1.5 shrink-0">
                                      {item.badge !== undefined && (
                                        <span
                                          className="min-w-5 rounded-full bg-primary px-1.5 text-center font-mono text-xs font-semibold tabular-nums text-primary-foreground"
                                          aria-label={`${item.badge} not acknowledged`}
                                        >
                                          {item.badge}
                                        </span>
                                      )}
                                      {hasChildren && (
                                        <ChevronDown
                                          className={`size-3 text-sidebar transition-transform duration-150 ${
                                            isExpanded ? 'rotate-0' : '-rotate-90'
                                          }`}
                                        />
                                      )}
                                    </div>
                                  )}
                                </div>
                              }
                            />

                            {/* Rail tooltip on collapsed state. The flyout already shows the name. */}
                            {sidebarMinimized && activeFlyoutItem?.item.id !== item.id && (
                              <TooltipContent
                                arrow={false}
                                side="right"
                                sideOffset={14}
                                className={RAIL_TOOLTIP}
                              >
                                <span>{item.label}</span>
                                {item.badge !== undefined && (
                                  <span className="ml-1.5 px-1 rounded bg-accent font-mono text-xs text-foreground">
                                    {item.badge}
                                  </span>
                                )}
                              </TooltipContent>
                            )}
                          </Tooltip>

                          {/* Expanded Children Tree (Up to 3 levels) */}
                          {!sidebarMinimized && hasChildren && isExpanded && (
                            <div className="ml-5 pl-3 border-l border-sidebar flex flex-col gap-0.5 my-1 animate-in fade-in-50 duration-150">
                              {item.children?.map((child) => {
                                const isChildActive = location.pathname === child.route || (child.route.startsWith('/settings/') && location.pathname.startsWith(`${child.route}/`));
                                const hasGrandChildren = child.children && child.children.length > 0;

                                return (
                                  <div key={child.id} className="flex flex-col">
                                    <Link
                                      className={`flex items-center justify-between px-2 py-1.5 text-xs font-medium rounded cursor-pointer transition-colors ${
                                        isChildActive
                                          ? 'bg-sidebar-active text-sidebar-active font-semibold'
                                          : 'text-sidebar hover:bg-sidebar-hover hover:text-sidebar-active'
                                      }`}
                                      to={child.route}
                                      aria-current={isChildActive ? 'page' : undefined}
                                    >
                                      <span className="truncate">{child.label}</span>
                                      {child.badge !== undefined && (
                                        <span className="px-1 py-0.2 rounded text-[10px] font-mono bg-muted text-muted-foreground">
                                          {child.badge}
                                        </span>
                                      )}
                                    </Link>

                                    {/* 3rd Level Indentation */}
                                    {hasGrandChildren && (
                                      <div className="ml-3 pl-2 border-l border-border flex flex-col gap-0.5 my-0.5">
                                        {child.children?.map((grandChild) => {
                                          const isGrandActive = location.pathname === grandChild.route;
                                          return (
                                            <div
                                              key={grandChild.id}
                                              className={`px-2 py-1 text-[11px] rounded cursor-pointer transition-colors flex items-center justify-between ${
                                                isGrandActive
                                                  ? 'text-primary font-semibold'
                                                  : 'text-muted-foreground hover:text-foreground'
                                              }`}
                                              onClick={() => navigate(grandChild.route)}
                                            >
                                              <span className="truncate">{grandChild.label}</span>
                                              {grandChild.badge !== undefined && (
                                                <span className="text-[10px] font-mono text-muted-foreground">
                                                  {grandChild.badge}
                                                </span>
                                              )}
                                            </div>
                                          );
                                        })}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>

              {/* Collapsed Rail Flyout Panel anchored to rail dock */}
              {(sidebarMinimized || isTabletLandscape) && activeFlyoutItem && (
                <div
                  style={{ top: `${activeFlyoutItem.top}px`, left: isTabletLandscape ? '80px' : '60px' }}
                  className="absolute w-64 bg-popover rounded-xl p-3 z-50 animate-in fade-in-50 slide-in-from-left-2 duration-150 shadow-2xl border border-border"
                  onMouseEnter={handleFlyoutMouseEnter}
                  onMouseLeave={handleFlyoutMouseLeave}
                >
                  <div className="flex items-center gap-2 pb-2 mb-2 border-b border-border">
                    <activeFlyoutItem.item.icon className="size-4 text-primary" />
                    <div className="flex flex-col min-w-0">
                      <span className="text-xs font-bold text-foreground truncate">
                        {activeFlyoutItem.item.label}
                      </span>
                      {activeFlyoutItem.item.description && (
                        <span className="text-xs text-muted-foreground truncate">
                          {activeFlyoutItem.item.description}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col gap-1 max-h-80 overflow-y-auto">
                    {activeFlyoutItem.item.children?.map((sub) => (
                      <div key={sub.id} className="flex flex-col">
                        <div
                          onClick={() => {
                            navigate(sub.route);
                            setActiveFlyoutItem(null);
                          }}
                          className={`flex items-center justify-between min-h-[48px] h-12 px-3 rounded-lg text-xs cursor-pointer transition-colors ${
                            location.pathname === sub.route
                              ? 'bg-muted text-foreground font-semibold'
                              : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                          }`}
                        >
                          <span className="truncate font-medium">{sub.label}</span>
                          {sub.badge !== undefined && (
                            <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-destructive text-white font-bold">
                              {sub.badge}
                            </span>
                          )}
                        </div>

                        {/* 3rd level inside flyout */}
                        {sub.children && (
                          <div className="ml-3 pl-2 border-l border-border flex flex-col gap-1 my-1">
                            {sub.children.map((leaf) => (
                              <div
                                key={leaf.id}
                                onClick={() => {
                                  navigate(leaf.route);
                                  setActiveFlyoutItem(null);
                                }}
                                className={`min-h-[44px] h-11 px-3 py-1 rounded text-[11px] cursor-pointer transition-colors flex items-center justify-between ${
                                  location.pathname === leaf.route
                                    ? 'text-primary font-semibold'
                                    : 'text-muted-foreground hover:text-foreground'
                                }`}
                              >
                                <span className="truncate">{leaf.label}</span>
                                {leaf.badge !== undefined && (
                                  <span className="text-[10px] font-mono text-muted-foreground">
                                    {leaf.badge}
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Bottom Log out button */}
              <div className="px-2.5 py-3 border-t border-sidebar mt-auto shrink-0">
                {isTabletLandscape ? (
                  <div
                    className="flex flex-col items-center justify-center h-[56px] w-full rounded-lg cursor-pointer text-xs font-medium transition-all text-sidebar hover:text-sidebar-active hover:bg-sidebar-hover"
                    onClick={handleLogout}
                    role="button"
                    tabIndex={0}
                  >
                    <LogOut className="size-5 shrink-0" strokeWidth={1.5} />
                    <span className="text-xs leading-tight text-center mt-0.5">Log out</span>
                  </div>
                ) : (
                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <div
                          className={`flex items-center gap-2.5 px-2.5 h-10 rounded-lg cursor-pointer text-xs font-medium transition-all text-sidebar hover:text-sidebar-active hover:bg-sidebar-hover ${
                            sidebarMinimized ? 'justify-center' : ''
                          }`}
                          onClick={handleLogout}
                          tabIndex={0}
                          role="button"
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleLogout();
                          }}
                        >
                          <LogOut className="size-5 shrink-0" strokeWidth={1.5} />
                          {!sidebarMinimized && <span className="truncate">Log out</span>}
                        </div>
                      }
                    />
                    {sidebarMinimized && (
                      <TooltipContent
                        arrow={false}
                        side="right"
                        sideOffset={14}
                        className={RAIL_TOOLTIP}
                      >
                        <span>Log out</span>
                      </TooltipContent>
                    )}
                  </Tooltip>
                )}
              </div>
            </aside>
          )}
        <div className="relative flex min-w-0 flex-1 flex-col print:block">
        <ImpersonationBanner />
        {/* Header, as on staging: sidebar toggle and page name on the left, site and account on the right. */}
        <header
          style={{ zIndex: OVERVIEW_Z_INDEX.headerAndBars }}
          className="print-hidden flex h-[60px] shrink-0 select-none items-center justify-between gap-4 border-b border-border bg-card px-4 sm:px-6"
        >
          <div className="flex min-w-0 items-center gap-3">
            <Tooltip>
              <TooltipTrigger
                render={
                  <button
                    type="button"
                    onClick={() => (isTabletPortrait || viewportWidth < 1024 ? setMobileNavOpen(true) : handleToggleSidebar())}
                    className={`flex shrink-0 cursor-pointer items-center justify-center rounded-lg text-foreground transition-colors hover:bg-muted focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary ${isTablet ? 'size-11' : 'size-8'}`}
                    aria-label="Toggle sidebar"
                  >
                    <PanelLeft className="size-4" strokeWidth={1.5} />
                  </button>
                }
              />
              <TooltipContent arrow={false} side="bottom" sideOffset={6} className={RAIL_TOOLTIP}>
                Toggle sidebar
              </TooltipContent>
            </Tooltip>
            <span aria-hidden="true" className="h-5 w-px shrink-0 bg-border" />
            <p className="truncate text-sm font-semibold text-foreground">{header.title}</p>
          </div>

          <div className="flex min-w-0 shrink-0 items-center gap-3">
            {!header.record && (
              <>
            <DropdownMenu>
              <DropdownMenuTrigger
                className="flex h-9 min-w-0 cursor-pointer select-none items-center gap-2 rounded-lg border border-border px-3 text-xs font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary"
                aria-label={`Select site, ${selectedSite}`}
              >
                <MapPin className="size-3.5 text-muted-foreground shrink-0" />
                <span className="hidden truncate sm:inline">{selectedSite}</span>
                <ChevronDown className="size-3 text-muted-foreground shrink-0" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56 text-xs">
                <DropdownMenuGroup>
                  <DropdownMenuLabel className="text-xs text-muted-foreground">
                    Monitoring region
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {locations.map((loc) => (
                    <DropdownMenuItem
                      key={loc}
                      onClick={() => setSelectedSite(loc)}
                      className="cursor-pointer flex items-center justify-between text-xs"
                    >
                      <span>{loc}</span>
                      {selectedSite === loc && <Check className="size-3.5" strokeWidth={1.5} />}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
                <span aria-hidden="true" className="h-5 w-px shrink-0 bg-border" />
              </>
            )}

            {/* Account menu: search, live data, appearance, display mode, prototype tools and log out. */}
            <DropdownMenu>
              <DropdownMenuTrigger
                className="flex items-center gap-2 p-1 rounded-md hover:bg-muted transition-colors focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary cursor-pointer select-none"
                aria-label={`User account menu, role ${roleName}`}
              >
                <div className="size-8 rounded-full bg-accent text-foreground flex items-center justify-center text-xs font-semibold">
                  {(actualUser?.name ?? 'A').charAt(0).toUpperCase()}
                </div>
                <span className="hidden min-w-0 flex-col items-start leading-tight sm:flex">
                  <span className="max-w-32 truncate text-xs font-semibold text-foreground">{actualUser?.name ?? 'Admin'}</span>
                  <span className="text-xs text-muted-foreground">{roleName}</span>
                </span>
                <ChevronDown className="size-3 text-muted-foreground" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-64 bg-popover border border-border text-popover-foreground z-50">
                <div className="px-2 py-1.5 border-b border-border">
                  <div className="text-xs font-semibold">{actualAccountLabel || 'Ahmad Syukri'}</div>
                  <div className="text-xs text-muted-foreground">TM Operations • Network Command</div>
                </div>

                <RoleSwitchMenu />

                <DropdownMenuGroup>
                  <DropdownMenuItem onClick={() => setSearchOpen(true)} className="cursor-pointer justify-between text-xs">
                    <span className="flex items-center gap-2"><Search className="size-3.5" />Search</span>
                    <kbd className="rounded border border-border bg-muted px-1.5 font-mono text-xs text-muted-foreground">/</kbd>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => overview.setLiveState(overview.liveState === 'live' ? 'paused' : 'live')} className="cursor-pointer gap-2 text-xs">
                    {overview.liveState === 'live' ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
                    <span>{overview.liveState === 'live' ? 'Pause live data' : 'Resume live data'}</span>
                  </DropdownMenuItem>
                </DropdownMenuGroup>

                <DropdownMenuSeparator />

                {canOpenAdministration(role) && (
                  <>
                    <DropdownMenuGroup>
                      <DropdownMenuItem onClick={() => navigate('/planned/admin')} className="cursor-pointer text-xs">
                        <span>Administration settings</span>
                      </DropdownMenuItem>
                    </DropdownMenuGroup>

                    <DropdownMenuSeparator />
                  </>
                )}

                <DropdownMenuGroup>
                  <DropdownMenuLabel className="text-xs text-muted-foreground">Appearance</DropdownMenuLabel>
                  <DropdownMenuItem
                    onClick={() => {
                      if (theme !== 'light') toggleTheme();
                    }}
                    className="cursor-pointer text-xs flex items-center justify-between"
                  >
                    <div className="flex items-center gap-2">
                      <Sun className="size-3.5" />
                      <span>Light theme</span>
                    </div>
                    {theme === 'light' && <span className="text-xs text-primary">✓</span>}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => {
                      if (theme !== 'dark') toggleTheme();
                    }}
                    className="cursor-pointer text-xs flex items-center justify-between"
                  >
                    <div className="flex items-center gap-2">
                      <Moon className="size-3.5" />
                      <span>Dark theme</span>
                    </div>
                    {theme === 'dark' && <span className="text-xs text-primary">✓</span>}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => toggleTheme()}
                    className="cursor-pointer text-xs flex items-center justify-between"
                  >
                    <div className="flex items-center gap-2">
                      <Laptop className="size-3.5" />
                      <span>Toggle (Shift+T)</span>
                    </div>
                  </DropdownMenuItem>
                </DropdownMenuGroup>

                <DropdownMenuSeparator />

                <DropdownMenuGroup>
                  <DropdownMenuLabel className="text-xs text-muted-foreground">Display mode</DropdownMenuLabel>
                  <DropdownMenuItem
                    onClick={() => setModeSetting('auto')}
                    className="cursor-pointer text-xs flex items-center justify-between"
                  >
                    <div className="flex items-center gap-2">
                      <Sparkles className="size-3.5" />
                      <span>Auto ({resolvedMode})</span>
                    </div>
                    {modeSetting === 'auto' && <span className="text-xs text-primary">✓</span>}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => setModeSetting('tablet')}
                    className="cursor-pointer text-xs flex items-center justify-between"
                  >
                    <div className="flex items-center gap-2">
                      <Tablet className="size-3.5" />
                      <span>Tablet mode</span>
                    </div>
                    {modeSetting === 'tablet' && <span className="text-xs text-primary">✓</span>}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => setModeSetting('desktop')}
                    className="cursor-pointer text-xs flex items-center justify-between"
                  >
                    <div className="flex items-center gap-2">
                      <Laptop className="size-3.5" />
                      <span>Desktop mode</span>
                    </div>
                    {modeSetting === 'desktop' && <span className="text-xs text-primary">✓</span>}
                  </DropdownMenuItem>
                </DropdownMenuGroup>

                <DropdownMenuSeparator />

                {/* Preview Data Mode (Jalan Bandar Lama & Simulated Endpoints) */}
                <DropdownMenuGroup>
                  <DropdownMenuLabel className="text-xs text-muted-foreground flex items-center justify-between">
                    <span>Preview data mode</span>
                    {previewDataMode && <span className="text-xs font-mono text-status-warning font-bold">PREVIEW</span>}
                  </DropdownMenuLabel>
                  <DropdownMenuItem
                    onClick={() => {
                      const next = !previewDataMode;
                      setPreviewDataMode(next);
                      if (next) setSelectedSite('Jalan Bandar Lama');
                      else if (selectedSite === 'Jalan Bandar Lama') setSelectedSite('Teluk Panglima Garang');
                    }}
                    className="cursor-pointer text-xs flex items-center justify-between"
                  >
                    <span>Jalan Bandar Lama demo</span>
                    {previewDataMode && <span className="text-xs text-primary">✓</span>}
                  </DropdownMenuItem>
                  {(tagsPreview || sitesPreview || assetsPreview) && (
                    <DropdownMenuItem onClick={() => setPrototypeToolsOpen(true)} className="cursor-pointer text-xs">
                      <span>Prototype tools</span>
                    </DropdownMenuItem>
                  )}
                </DropdownMenuGroup>

                <DropdownMenuSeparator />

                {/* Developer Flag: Preview Clip States (Section 4.3) */}
                <DropdownMenuGroup>
                  <DropdownMenuLabel className="text-xs text-muted-foreground flex items-center justify-between">
                    <span>Preview clip states</span>
                    {previewClipStatus && <span className="text-xs font-mono text-status-warning font-bold">PREVIEW</span>}
                  </DropdownMenuLabel>
                  <DropdownMenuItem
                    onClick={() => setPreviewClipStatus(null)}
                    className="cursor-pointer text-xs flex items-center justify-between"
                  >
                    <span>Real data (no forced state)</span>
                    {previewClipStatus === null && <span className="text-xs text-primary">✓</span>}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => setPreviewClipStatus('not_requested')}
                    className="cursor-pointer text-xs flex items-center justify-between"
                  >
                    <span>Not requested</span>
                    {previewClipStatus === 'not_requested' && <span className="text-xs text-primary">✓</span>}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => setPreviewClipStatus('requested')}
                    className="cursor-pointer text-xs flex items-center justify-between"
                  >
                    <span>Requested (waiting)</span>
                    {previewClipStatus === 'requested' && <span className="text-xs text-primary">✓</span>}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => setPreviewClipStatus('uploading')}
                    className="cursor-pointer text-xs flex items-center justify-between"
                  >
                    <span>Uploading (progress)</span>
                    {previewClipStatus === 'uploading' && <span className="text-xs text-primary">✓</span>}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => setPreviewClipStatus('ready')}
                    className="cursor-pointer text-xs flex items-center justify-between"
                  >
                    <span>Ready (video player)</span>
                    {previewClipStatus === 'ready' && <span className="text-xs text-primary">✓</span>}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => setPreviewClipStatus('failed')}
                    className="cursor-pointer text-xs flex items-center justify-between"
                  >
                    <span>Failed (camera error)</span>
                    {previewClipStatus === 'failed' && <span className="text-xs text-primary">✓</span>}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => setPreviewClipStatus('expired')}
                    className="cursor-pointer text-xs flex items-center justify-between"
                  >
                    <span>Expired</span>
                    {previewClipStatus === 'expired' && <span className="text-xs text-primary">✓</span>}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => setPreviewClipStatus('device_offline')}
                    className="cursor-pointer text-xs flex items-center justify-between"
                  >
                    <span>Device offline</span>
                    {previewClipStatus === 'device_offline' && <span className="text-xs text-primary">✓</span>}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => setPreviewClipStatus('no_permission')}
                    className="cursor-pointer text-xs flex items-center justify-between"
                  >
                    <span>No permission</span>
                    {previewClipStatus === 'no_permission' && <span className="text-xs text-primary">✓</span>}
                  </DropdownMenuItem>
                </DropdownMenuGroup>

                <DropdownMenuSeparator />

                <DropdownMenuGroup>
                  <DropdownMenuItem onClick={handleLogout} className="cursor-pointer text-xs text-destructive focus:text-destructive">
                    <LogOut className="mr-2 size-3.5" />
                    <span>Log out</span>
                  </DropdownMenuItem>
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        {/* Global Search Dialog */}
        <GlobalSearchCommand open={searchOpen} onOpenChange={setSearchOpen} />
        {(tagsPreview || sitesPreview || assetsPreview) && <PrototypeToolsSheet open={prototypeToolsOpen} onOpenChange={setPrototypeToolsOpen} />}
        {tagsPreview && <TagEventsDialog />}

          {/* Mobile Sheet Navigation (< 1024px or Portrait Tablet) */}
          <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
            <SheetContent side="left" className="p-0 w-80 max-w-[85vw] bg-card border-r border-border flex flex-col">
              <SheetHeader className="p-4 border-b border-border flex flex-row items-center justify-between">
                <SheetTitle className="text-sm font-bold text-foreground">
                  <Logo className="h-5 w-auto" markOnly mono />
                  <span className="sr-only">Falcon navigation</span>
                </SheetTitle>
              </SheetHeader>

              <div className="flex-1 overflow-y-auto p-3 space-y-4">
                {visibleNavigation.map((sec) => (
                  <div key={sec.id} className="space-y-1">
                    {sec.label && (
                      <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground px-2">
                        {sec.label}
                      </div>
                    )}
                    {sec.items.map((item) => {
                      const isItemActive = isNavItemActive(item);
                      return (
                        <div key={item.id} className="space-y-1">
                          <div
                            onClick={() => {
                              navigate(item.route);
                              setMobileNavOpen(false);
                            }}
                            className={`flex items-center justify-between min-h-[48px] h-12 px-3.5 rounded-lg text-sm font-medium cursor-pointer transition-colors ${
                              isItemActive
                                ? 'bg-muted text-foreground font-semibold'
                                : 'text-foreground hover:bg-muted'
                            }`}
                          >
                            <div className="flex items-center gap-3">
                              <item.icon className="size-5" strokeWidth={1.5} />
                              <span>{item.label}</span>
                            </div>
                            {item.badge !== undefined && (
                              <span className="px-2 py-0.5 rounded-full text-xs font-mono bg-accent text-foreground font-semibold">
                                {item.badge}
                              </span>
                            )}
                          </div>

                          {item.children && (
                            <div className="ml-6 pl-3 border-l border-border space-y-1">
                              {item.children.map((child) => (
                                <div
                                  key={child.id}
                                  onClick={() => {
                                    navigate(child.route);
                                    setMobileNavOpen(false);
                                  }}
                                  className={`flex items-center justify-between min-h-[44px] h-11 px-3 text-xs font-medium rounded-md cursor-pointer transition-colors ${
                                    location.pathname === child.route
                                      ? 'text-foreground font-semibold bg-muted'
                                      : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                                  }`}
                                >
                                  <span>{child.label}</span>
                                  {child.badge !== undefined && (
                                    <span className="px-1.5 py-0.2 rounded text-xs font-mono bg-muted text-muted-foreground">
                                      {child.badge}
                                    </span>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>

              <div className="p-3 border-t border-border">
                <Button
                  variant="ghost"
                  className="w-full justify-start gap-2 min-h-[48px] h-12 text-xs text-muted-foreground hover:text-foreground"
                  onClick={handleLogout}
                >
                  <LogOut className="size-4.5" />
                  <span>Log out</span>
                </Button>
              </div>
            </SheetContent>
          </Sheet>

          {/* Main Workspace: Full Bleed for Map-First Pages (Overview & Asset Maps) */}
          <main className={`flex-1 flex flex-col min-w-0 min-h-0 h-full max-h-full print:block print:h-auto print:max-h-none print:overflow-visible print:p-0 ${isFullBleedMap ? 'overflow-hidden p-0 relative' : 'overflow-y-auto p-4 lg:p-6 has-data-sticky-tabs:scroll-pt-30'}`}>
            {!isFullBleedMap &&
              !location.pathname.startsWith('/events') &&
              !location.pathname.startsWith('/threats') &&
              !location.pathname.startsWith('/predictive') &&
              !location.pathname.startsWith('/assets/poles') &&
              !location.pathname.startsWith('/assets/cable-spans') &&
              !location.pathname.startsWith('/assets/inventory') &&
              !location.pathname.startsWith('/assets/devices') &&
              !isRegisterPath(location.pathname) && (
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-4 select-none">
                <span className="hover:text-foreground cursor-pointer transition-colors" onClick={() => navigate('/overview')}>
                  Falcon
                </span>
                {breadcrumbs.map((crumb, idx) => (
                  <React.Fragment key={crumb + idx}>
                    <ChevronRight className="size-3 text-muted-foreground" />
                    {crumb === 'Sites' && idx < breadcrumbs.length - 1 ? (
                      <Link to="/settings/sites" className="rounded hover:text-foreground focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary transition-colors">
                        {crumb}
                      </Link>
                    ) : (
                      <span
                        onClick={() => {
                          if (crumb === 'Cases') navigate('/cases');
                        }}
                        className={
                          idx === breadcrumbs.length - 1
                            ? 'font-semibold text-foreground'
                            : 'hover:text-foreground cursor-pointer transition-colors'
                        }
                      >
                        {crumb}
                      </span>
                    )}
                  </React.Fragment>
                ))}
              </div>
            )}
            {children}
          </main>
        </div>
      </div>
    </TooltipProvider>
  );
};
