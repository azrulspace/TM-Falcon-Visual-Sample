/** The fixed colour palette and icon list a category can use. Colours are tokens, never raw values. */
import { CATEGORY_COLOURS } from './config';
import { Antenna, Archive, Box, Cable, CircleDot, Cylinder, GitMerge, MapPin, Route, Server, Shield, type LucideIcon } from 'lucide-react';

export type CategoryColour = (typeof CATEGORY_COLOURS)[number];

/** Full class names, so Tailwind keeps them. */
export const COLOUR_CLASSES: Record<CategoryColour, { badge: string; avatar: string; swatch: string; edge: string }> = {
  purple: { badge: 'bg-category-purple-tint text-category-purple', avatar: 'bg-category-purple text-background', swatch: 'bg-category-purple', edge: 'border-category-purple' },
  blue: { badge: 'bg-category-blue-tint text-category-blue', avatar: 'bg-category-blue text-background', swatch: 'bg-category-blue', edge: 'border-category-blue' },
  teal: { badge: 'bg-category-teal-tint text-category-teal', avatar: 'bg-category-teal text-background', swatch: 'bg-category-teal', edge: 'border-category-teal' },
  aqua: { badge: 'bg-category-aqua-tint text-category-aqua', avatar: 'bg-category-aqua text-background', swatch: 'bg-category-aqua', edge: 'border-category-aqua' },
  orange: { badge: 'bg-category-orange-tint text-category-orange', avatar: 'bg-category-orange text-background', swatch: 'bg-category-orange', edge: 'border-category-orange' },
  amber: { badge: 'bg-category-amber-tint text-category-amber', avatar: 'bg-category-amber text-background', swatch: 'bg-category-amber', edge: 'border-category-amber' },
  slate: { badge: 'bg-category-slate-tint text-category-slate', avatar: 'bg-category-slate text-background', swatch: 'bg-category-slate', edge: 'border-category-slate' },
  green: { badge: 'bg-category-green-tint text-category-green', avatar: 'bg-category-green text-background', swatch: 'bg-category-green', edge: 'border-category-green' },
  red: { badge: 'bg-category-red-tint text-category-red', avatar: 'bg-category-red text-background', swatch: 'bg-category-red', edge: 'border-category-red' },
};

export const colourClasses = (colour: string | undefined) => COLOUR_CLASSES[(colour as CategoryColour) in COLOUR_CLASSES ? (colour as CategoryColour) : 'slate'];

/** The colour as a value the map can paint with, read from the active theme. */
export function readCategoryColour(colour: string | undefined): string {
  const key = (colour as CategoryColour) in COLOUR_CLASSES ? colour : 'slate';
  return getComputedStyle(document.documentElement).getPropertyValue(`--category-${key}`).trim();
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
