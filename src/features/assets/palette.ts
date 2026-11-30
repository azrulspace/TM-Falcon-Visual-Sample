/** The icon list a category can use, and the category colour as the browser resolves it. */
import { Antenna, Archive, Box, Cable, CircleDot, Cylinder, GitMerge, MapPin, Route, Server, Shield, type LucideIcon } from 'lucide-react';
import { normalizeHex } from '@/lib/colour';
import { isPaletteKey } from './colours';

/** The colour as a value the map can paint with. Palette keys are read from the active theme. */
export function readCategoryColour(colour: string | undefined): string {
  const custom = isPaletteKey(colour) ? null : normalizeHex(colour ?? '');
  if (custom) return custom;
  const key = isPaletteKey(colour) ? colour : 'slate';
  return getComputedStyle(document.documentElement).getPropertyValue(`--category-${key}`).trim().toUpperCase();
}

/** The card colour of the dark theme, read from the tokens whichever theme is active. */
export function readDarkSurface(): string {
  const probe = document.createElement('div');
  probe.className = 'dark';
  document.body.appendChild(probe);
  const value = getComputedStyle(probe).getPropertyValue('--card').trim();
  probe.remove();
  return value;
}

export const CATEGORY_ICONS: Record<string, { label: string; icon: LucideIcon }> = {
  server: { label: 'server', icon: Server },
  archive: { label: 'archive', icon: Archive },
  circleDot: { label: 'circle dot', icon: CircleDot },
  cable: { label: 'cable', icon: Cable },
  gitMerge: { label: 'git merge', icon: GitMerge },
  route: { label: 'route', icon: Route },
  cylinder: { label: 'cylinder', icon: Cylinder },
  box: { label: 'box', icon: Box },
  antenna: { label: 'antenna', icon: Antenna },
  shield: { label: 'shield', icon: Shield },
  mapPin: { label: 'map pin', icon: MapPin },
};

export const categoryIcon = (icon: string | undefined) => CATEGORY_ICONS[icon ?? '']?.icon ?? Box;
