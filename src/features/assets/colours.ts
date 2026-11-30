/**
 * A category colour is a palette key, which follows the theme, or a custom hex value chosen by a
 * person and stored in the category record. Both reach the screen as CSS variables, read by the
 * category_* classes in index.css.
 */
import { normalizeHex, readableOn } from '../../lib/colour.ts';
import { CATEGORY_COLOURS } from './config.ts';
import type { Category } from './types.ts';

export type CategoryColour = (typeof CATEGORY_COLOURS)[number];

/** The CSS variables the category_* classes read. */
export const INK = '--category-ink';
export const ON = '--category-on';

export const isPaletteKey = (colour: string | undefined): colour is CategoryColour => (CATEGORY_COLOURS as readonly string[]).includes(colour ?? '');

/** The CSS value of a category colour. An unknown value falls back to the neutral key. */
export function categoryInk(colour: string | undefined): string {
  if (isPaletteKey(colour)) return `var(--category-${colour})`;
  return normalizeHex(colour ?? '') ?? 'var(--category-slate)';
}

/** The colour of an icon placed on the category colour. */
export function categoryOn(colour: string | undefined): string {
  const hex = isPaletteKey(colour) ? null : normalizeHex(colour ?? '');
  return hex ? `var(--category-on-${readableOn(hex)})` : 'var(--background)';
}

export const categoryVariables = (colour: string | undefined) => ({ [INK]: categoryInk(colour), [ON]: categoryOn(colour) });

/** Class of one category, for surfaces that can only take class names, such as the map symbols. */
export const categoryClass = (code: string) => `cat_${code}`;

/** One rule per category, built from the stored records. */
export function categoryStyleSheet(categories: Category[]): string {
  return categories
    .map((category) => `.${categoryClass(category.code)}{${INK}:${categoryInk(category.colour)};${ON}:${categoryOn(category.colour)}}`)
    .join('\n');
}
