import {
  LayoutGrid,
  ShieldAlert,
  MapPinned,
  Map as MapIcon,
  TrendingUp,
  Settings,
  Activity,
  Layers,
  FileText,
  AlertTriangle,
  Cctv,
  Tags,
  Boxes,
  PawPrint,
  Construction,
  type LucideIcon,
} from 'lucide-react';
import type { ThreatId } from '@/features/threats/types';

export interface NavItem {
  id: string;
  label: string;
  icon: LucideIcon;
  route: string;
  badge?: number | string;
  description?: string;
  children?: NavItem[];
  permission?: string;
  /** Paths that mark this item active (the route itself when omitted). */
  activePrefixes?: string[];
  /** Set on threat items: the sidebar shows the count of events not acknowledged yet. */
  threatId?: ThreatId;
  /** Not in the sidebar. Search still finds the page. */
  searchOnly?: boolean;
}

export interface NavSection {
  id: string;
  label: string;
  items: NavItem[];
}

/**
 * Sidebar (TFV 357): Overview, then one item per threat, then shared platform modules and system.
 * The standalone Event inbox, Cases and Devices menus moved under the threats; their routes stay
 * as consolidated views reached from Overview.
 */
export const navigationConfig: NavSection[] = [
  {
    id: 'home',
    label: '',
    items: [
      {
        id: 'overview',
        label: 'Overview',
        icon: LayoutGrid,
        route: '/overview',
        description: 'Consolidated view across the threats you can access',
        activePrefixes: ['/overview'],
      },
    ],
  },
  {
    id: 'threats',
    label: 'THREATS',
    items: [
      { id: 'threat-animal', label: 'Animal and rodent', icon: PawPrint, route: '/threats/animal', permission: 'threat:animal', threatId: 'animal', activePrefixes: ['/threats/animal'] },
      { id: 'threat-construction', label: 'Construction', icon: Construction, route: '/threats/construction', permission: 'threat:construction', threatId: 'construction', activePrefixes: ['/threats/construction'] },
      { id: 'threat-theft', label: 'Theft and vandalism', icon: ShieldAlert, route: '/threats/theft', permission: 'threat:theft', threatId: 'theft', activePrefixes: ['/threats/theft'] },
    ],
  },
  {
    id: 'platform',
    label: 'PLATFORM',
    items: [
      {
        id: 'assets-devices',
        label: 'Assets and cables',
        icon: MapPinned,
        route: '/assets',
        description: 'Shared inventory of assets, cables and maps',
        activePrefixes: ['/assets', '/cables'],
        children: [
          { id: 'assets-register', label: 'Assets', icon: Boxes, route: '/assets' },
          { id: 'assets-cables', label: 'Cables', icon: Layers, route: '/cables' },
          { id: 'assets-poles', label: 'Poles', icon: MapPinned, route: '/assets/poles' },
          { id: 'assets-cable-spans', label: 'Cable spans', icon: Activity, route: '/assets/cable-spans' },
          { id: 'assets-maps', label: 'Asset maps', icon: MapIcon, route: '/assets/maps' },
        ],
      },
      {
        id: 'live-view',
        label: 'Live view',
        icon: Cctv,
        route: '/live',
        description: 'Live video from installed cameras',
        activePrefixes: ['/live'],
      },
      {
        id: 'risk-management',
        label: 'Risk and preventive work',
        icon: AlertTriangle,
        route: '/risk',
        description: 'Risk segments and preventive work',
        activePrefixes: ['/risk'],
        searchOnly: true,
      },
    ],
  },
  {
    id: 'predictive',
    label: '',
    items: [
      {
        id: 'predictive-tickets',
        label: 'Predictive',
        icon: TrendingUp,
        route: '/predictive',
        description: 'How many fault tickets to expect per threat, and where.',
        activePrefixes: ['/predictive'],
      },
    ],
  },
  {
    id: 'system',
    label: 'SYSTEM',
    items: [
      {
        id: 'settings',
        label: 'Administration',
        icon: Settings,
        route: '/settings/sites',
        description: 'Sites, reference data, users and roles',
        activePrefixes: ['/settings'],
        permission: 'administration',
        children: [
          { id: 'settings-sites', label: 'Sites', icon: MapPinned, route: '/settings/sites', permission: 'sites' },
          { id: 'settings-tags', label: 'Tag management', icon: Tags, route: '/settings/tags', permission: 'tag-management' },
          { id: 'admin-users', label: 'User management', icon: Settings, route: '/planned/admin/users' },
          { id: 'admin-roles', label: 'Roles and permissions', icon: Settings, route: '/planned/admin/roles' },
          { id: 'admin-imports', label: 'Data imports', icon: FileText, route: '/assets/import' },
        ],
      },
    ],
  },
];

// Helper to flatten all searchable routes with full breadcrumb paths
export interface FlatNavRoute {
  id: string;
  label: string;
  fullPath: string[];
  route: string;
  icon: LucideIcon;
  badge?: number | string;
  section: string;
}

/** Every route as a flat list for search. `allowed` hides items a role may not see. */
export function getFlattenedNavRoutes(allowed: (permission: string) => boolean = () => true): FlatNavRoute[] {
  const routes: FlatNavRoute[] = [];

  function traverse(item: NavItem, path: string[], sectionName: string) {
    if (item.permission && !allowed(item.permission)) return;
    const currentPath = [...path, item.label];
    routes.push({
      id: item.id,
      label: item.label,
      fullPath: currentPath,
      route: item.route,
      icon: item.icon,
      badge: item.badge,
      section: sectionName,
    });

    if (item.children) {
      item.children.forEach((child) => traverse(child, currentPath, sectionName));
    }
  }

  navigationConfig.forEach((sec) => {
    sec.items.forEach((item) => traverse(item, [sec.label], sec.label));
  });

  return routes;
}
