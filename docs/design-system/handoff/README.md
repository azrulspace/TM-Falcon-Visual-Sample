# TM Falcon design tokens

Colours, type, radius and shadow for the Falcon console, in dark and light. The values are the same as the
Figma file (page "UI Style Guide"). Generated from the TM Falcon design tokens. Do not edit by hand.

| File | What it is |
| --- | --- |
| `falcon-tokens.css` | All CSS variables for both themes. Always needed. |
| `falcon-tailwind-v3.cjs` | Preset for Tailwind CSS v3. |
| `falcon-tailwind-v4.css` | Theme for Tailwind CSS v4. |
| `preview.html` | Open it in a browser to see every colour in both themes and copy its class. |

## Install

Check your version with `npm ls tailwindcss`, then follow one of the two.

### Tailwind v3

```css
/* main CSS file, before the @tailwind lines */
@import './falcon-tokens.css';
@tailwind base;
@tailwind components;
@tailwind utilities;
```

```js
// tailwind.config.js
module.exports = {
  presets: [require('./falcon-tailwind-v3.cjs')],
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
};
```

### Tailwind v4

```css
@import 'tailwindcss';
@import './falcon-tokens.css';
@import './falcon-tailwind-v4.css';
```

### Both versions

1. Install the fonts: `npm i @fontsource/inter @fontsource/geist-mono`, then import weights 400, 500, 600 and 700 of each.
2. Set the default theme: `<html class="dark">`. Remove the class for light.
3. Set the page: `<body class="bg-background text-foreground font-sans">`.
4. Remove your own definitions of the same names. A colour left in your `tailwind.config` wins over the preset, and a variable in a CSS file loaded later wins over `falcon-tokens.css`.
5. If staging started from the prototype's `tailwind.config.ts`, three things look different after this, as designed: `text-primary` and `border-primary` become the action blue (they were the text and border colour), and opacity classes such as `bg-primary/10` now show a colour (they had no effect). For plain text use `text-foreground`, for plain borders `border-border`.

## Rules

1. Use only the classes below. No hex values, no Tailwind palette classes such as `text-red-500`, and no primitives such as `var(--neutral-void)` in a component.
2. Do not write `dark:` for colour. The tokens already follow the theme.
3. A status or risk colour always comes with a label or an icon.
4. Use Inter for text and Geist Mono for ids, numbers, times and code.
5. Change a colour in the design first, then replace these files. Do not edit a value here.

## Example

```html
<section class="rounded-xl border border-border bg-card p-4 shadow-xs">
  <h3 class="text-sm font-semibold text-foreground">Device</h3>
  <p class="text-xs text-muted-foreground">Last seen <span class="font-mono">09:41</span></p>
  <span class="my-3 inline-block rounded-md border border-status-online-border bg-status-online-tint px-2 py-1 text-xs text-status-online">Online</span>
  <button class="block h-10 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground">Open event</button>
</section>
```

## Colours

### Surface

| Class | CSS variable | Dark | Light | Use for |
| --- | --- | --- | --- | --- |
| `bg-background` | `--background` | `#08090A` | `#F6F8FC` | Page canvas |
| `bg-card` | `--card` | `#141517` | `#FFFFFF` | Cards, panels, tables, top bar |
| `bg-popover` | `--popover` | `#1C1E21` | `#FFFFFF` | Menus, dialogs, sheets |
| `bg-muted` | `--muted` | `#1C1D20` | `#EEF2F8` | Table heads, hover, inset areas |
| `bg-secondary` | `--secondary` | `#1C1D20` | `#EEF2F8` | Secondary button |
| `bg-accent` | `--accent` | `#2A2D31` | `#EEF2F8` | Highlighted menu item |
| `bg-segment-active` | `--segment-active` | `#2A2D31` | `#FFFFFF` | Selected tab in a segmented control |
| `bg-overlay` | `--bg_overlay` | `rgba(0, 0, 0, 0.7)` | `rgba(0, 0, 0, 0.7)` | Scrim behind dialogs |

### Text

| Class | CSS variable | Dark | Light | Use for |
| --- | --- | --- | --- | --- |
| `text-foreground` | `--foreground` | `#FFFFFF` | `#0F172A` | Titles, values, primary text |
| `text-card-foreground` | `--card-foreground` | `#D0D6E0` | `#0F172A` | Text on cards |
| `text-popover-foreground` | `--popover-foreground` | `#D0D6E0` | `#0F172A` | Text in menus and dialogs |
| `text-secondary-foreground` | `--secondary-foreground` | `#D0D6E0` | `#0F172A` | Text on secondary buttons |
| `text-accent-foreground` | `--accent-foreground` | `#FFFFFF` | `#0F172A` | Text on highlighted items |
| `text-muted-foreground` | `--muted-foreground` | `#959AA3` | `#5B6780` | Labels, captions, helper text |
| `text-placeholder` | `--placeholder` | `#959AA3` | `#5B6780` | Input placeholder |
| `text-disabled` | `--disabled` | `#62666D` | `#94A3B8` | Disabled text only |

### Icon

| Class | CSS variable | Dark | Light | Use for |
| --- | --- | --- | --- | --- |
| `text-icon-default` | `--icon-default` | `#959AA3` | `#5B6780` | Icons beside text |
| `text-icon-inactive` | `--icon-inactive` | `#62666D` | `#7C8AA3` | Inactive icons |

### Border

| Class | CSS variable | Dark | Light | Use for |
| --- | --- | --- | --- | --- |
| `border-border` | `--border` | `#232529` | `#DDE3EE` | Cards, rows, dividers |
| `border-border-strong` | `--border-strong` | `#383B3F` | `#94A3B8` | Hover and active borders |
| `border-input` | `--input` | `#3E4147` | `#7C8AA3` | Form field boundary |
| `ring-ring` | `--ring` | `#4C86F5` | `#2F6FED` | Focus ring |

### Action

| Class | CSS variable | Dark | Light | Use for |
| --- | --- | --- | --- | --- |
| `bg-primary`, `text-primary` | `--primary` | `#2F6FED` | `#1D4ED8` | Main action, selection |
| `bg-link`, `text-link` | `--link` | `#4C86F5` | `#1D4ED8` | Text links |
| `text-primary-foreground` | `--primary-foreground` | `#FFFFFF` | `#FFFFFF` | Text on primary |
| `bg-destructive`, `text-destructive` | `--destructive` | `#EF4444` | `#B91C1C` | Destructive text and borders |
| `text-destructive-foreground` | `--destructive-foreground` | `#FFFFFF` | `#FFFFFF` | Text on destructive |
| `bg-error-solid` | `--bg_error_solid` | `#D92D20` | `#D92D20` | Destructive button fill |

### Sidebar

| Class | CSS variable | Dark | Light | Use for |
| --- | --- | --- | --- | --- |
| `bg-sidebar` | `--sidebar` | `#141517` | `#06013A` | Sidebar background |
| `text-sidebar-foreground` | `--sidebar-foreground` | `#D0D6E0` | `#E1DFFC` | Sidebar labels and icons |
| `bg-sidebar-primary`, `text-sidebar-primary` | `--sidebar-primary` | `#2F6FED` | `#1D4ED8` | Sidebar main action |
| `text-sidebar-primary-foreground` | `--sidebar-primary-foreground` | `#FFFFFF` | `#FFFFFF` | Text on active marker |
| `bg-sidebar-accent` | `--sidebar-accent` | `#2A2D31` | `#261C80` | Hover and active item |
| `text-sidebar-accent-foreground` | `--sidebar-accent-foreground` | `#FFFFFF` | `#FFFFFF` | Text on active item |
| `border-sidebar-border` | `--sidebar-border` | `#232529` | `#160F5C` | Sidebar dividers |
| `ring-sidebar-ring` | `--sidebar-ring` | `#4C86F5` | `#4C86F5` | Active marker and focus ring |

### Status

| Class | CSS variable | Dark | Light | Use for |
| --- | --- | --- | --- | --- |
| `bg-status-online`, `text-status-online` | `--status-online` | `#22C55E` | `#166B37` | Online, healthy, done |
| `bg-status-online-tint` | `--status-online-tint` | `rgba(34, 197, 94, 0.14)` | `rgba(34, 197, 94, 0.14)` | Online, healthy, done (fill) |
| `border-status-online-border` | `--status-online-border` | `rgba(34, 197, 94, 0.35)` | `rgba(34, 197, 94, 0.35)` | Online, healthy, done (border) |
| `bg-status-offline`, `text-status-offline` | `--status-offline` | `#EF4444` | `#B91C1C` | Offline, failed |
| `bg-status-offline-tint` | `--status-offline-tint` | `rgba(239, 68, 68, 0.14)` | `rgba(239, 68, 68, 0.14)` | Offline, failed (fill) |
| `border-status-offline-border` | `--status-offline-border` | `rgba(239, 68, 68, 0.35)` | `rgba(239, 68, 68, 0.35)` | Offline, failed (border) |
| `bg-status-stale`, `text-status-stale` | `--status-stale` | `#94A3B8` | `#4F5D75` | Stale, no recent data |
| `bg-status-stale-tint` | `--status-stale-tint` | `rgba(148, 163, 184, 0.14)` | `rgba(148, 163, 184, 0.14)` | Stale, no recent data (fill) |
| `border-status-stale-border` | `--status-stale-border` | `rgba(148, 163, 184, 0.35)` | `rgba(148, 163, 184, 0.35)` | Stale, no recent data (border) |
| `bg-status-warning`, `text-status-warning` | `--status-warning` | `#F5B301` | `#854D0E` | Needs attention |
| `bg-status-warning-tint` | `--status-warning-tint` | `rgba(245, 179, 1, 0.14)` | `rgba(245, 179, 1, 0.14)` | Needs attention (fill) |
| `border-status-warning-border` | `--status-warning-border` | `rgba(245, 179, 1, 0.35)` | `rgba(245, 179, 1, 0.35)` | Needs attention (border) |
| `bg-status-info`, `text-status-info` | `--status-info` | `#38BDF8` | `#0369A1` | Information, in progress |
| `bg-status-info-tint` | `--status-info-tint` | `rgba(56, 189, 248, 0.14)` | `rgba(56, 189, 248, 0.14)` | Information, in progress (fill) |
| `border-status-info-border` | `--status-info-border` | `rgba(56, 189, 248, 0.35)` | `rgba(56, 189, 248, 0.35)` | Information, in progress (border) |

### Severity

| Class | CSS variable | Dark | Light | Use for |
| --- | --- | --- | --- | --- |
| `bg-severity-critical`, `text-severity-critical` | `--severity-critical` | `#EF4444` | `#B91C1C` | Critical risk |
| `bg-severity-critical-tint` | `--severity-critical-tint` | `rgba(239, 68, 68, 0.14)` | `rgba(239, 68, 68, 0.14)` | Critical risk (fill) |
| `bg-severity-high`, `text-severity-high` | `--severity-high` | `#F97316` | `#A8380A` | High risk |
| `bg-severity-high-tint` | `--severity-high-tint` | `rgba(249, 115, 22, 0.14)` | `rgba(249, 115, 22, 0.14)` | High risk (fill) |
| `bg-severity-medium`, `text-severity-medium` | `--severity-medium` | `#F5B301` | `#854D0E` | Medium risk |
| `bg-severity-medium-tint` | `--severity-medium-tint` | `rgba(245, 179, 1, 0.14)` | `rgba(245, 179, 1, 0.14)` | Medium risk (fill) |
| `bg-severity-low`, `text-severity-low` | `--severity-low` | `#38BDF8` | `#0369A1` | Low risk |
| `bg-severity-low-tint` | `--severity-low-tint` | `rgba(56, 189, 248, 0.14)` | `rgba(56, 189, 248, 0.14)` | Low risk (fill) |

### Category

| Class | CSS variable | Dark | Light | Use for |
| --- | --- | --- | --- | --- |
| `bg-category-purple`, `text-category-purple` | `--category-purple` | `#C084FC` | `#7E22CE` | Asset category purple |
| `bg-category-blue`, `text-category-blue` | `--category-blue` | `#60A5FA` | `#1D4ED8` | Asset category blue |
| `bg-category-teal`, `text-category-teal` | `--category-teal` | `#2DD4BF` | `#0E665F` | Asset category teal |
| `bg-category-aqua`, `text-category-aqua` | `--category-aqua` | `#22D3EE` | `#0C627B` | Asset category aqua |
| `bg-category-orange`, `text-category-orange` | `--category-orange` | `#FB923C` | `#A8380A` | Asset category orange |
| `bg-category-amber`, `text-category-amber` | `--category-amber` | `#FACC15` | `#854D0E` | Asset category amber |
| `bg-category-slate`, `text-category-slate` | `--category-slate` | `#94A3B8` | `#475569` | Asset category slate |
| `bg-category-green`, `text-category-green` | `--category-green` | `#84CC16` | `#3F660C` | Asset category green |
| `bg-category-red`, `text-category-red` | `--category-red` | `#F87171` | `#B91C1C` | Asset category red |

### Elevation

| Class | CSS variable | Dark | Light | Use for |
| --- | --- | --- | --- | --- |
| `shadow-xs` | `--shadow_xs` | `rgba(0, 0, 0, 0.125)` | `rgba(16, 24, 40, 0.05)` | Card shadow |
| `shadow-overlay` | `--overlay-shadow` | `rgba(0, 0, 0, 0.5)` | `rgba(15, 23, 42, 0.08)` | Dialog and menu shadow |
| `shadow-overlay` | `--overlay-shadow` | `rgba(0, 0, 0, 0)` | `rgba(15, 23, 42, 0.04)` | Second layer, light only |
| `var(--pin-shadow)` | `--pin-shadow` | `rgba(0, 0, 0, 0.55)` | `rgba(15, 23, 42, 0.12)` | Beside pinned table columns |

## Type

`type-{size}` sets size and line height. Add `font-normal`, `font-medium`, `font-semibold` or `font-bold`, and `font-mono` for Geist Mono.

| Class | Size | Line height | Figma name |
| --- | --- | --- | --- |
| `type-64` | 64px | 1.2 | Display 1 |
| `type-56` | 56px | 1.2 | Display 2 |
| `type-48` | 48px | 1.25 | Display 3 |
| `type-40` | 40px | 1.25 | Heading 1 |
| `type-32` | 32px | 1.3 | Heading 2 |
| `type-28` | 28px | 1.35 | Heading 3 |
| `type-24` | 24px | 1.35 | Heading 4 |
| `type-20` | 20px | 1.4 | Paragraph 1 |
| `type-18` | 18px | 1.45 | Paragraph 2 |
| `type-16` | 16px | 1.5 | Body 1 |
| `type-14` | 14px | 1.45 | Body 2 |
| `type-12` | 12px | 1.35 | Caption |
| `type-10` | 10px | 1.3 | Label 1 |
| `type-8` | 8px | 1.25 | Label 2 |

## Radius

| Class | Size |
| --- | --- |
| `rounded-none` | 0px |
| `rounded-sm` | 4px |
| `rounded-md` | 6px |
| `rounded-lg` | 8px |
| `rounded-xl` | 12px |
| `rounded-2xl` | 16px |
| `rounded-full` | full |

## What changed

Compared with the CSS in the prototype before this package (commit 0458118). No dark value changed.

| Light variable | Before | Now |
| --- | --- | --- |
| `--placeholder` | `#64748B` | `#5B6780` |
| `--disabled` | `not set` | `#94A3B8` |
| `--icon-default` | `#64748B` | `#5B6780` |
| `--icon-inactive` | `#94A3B8` | `#7C8AA3` |
| `--input` | `#DDE3EE` | `#7C8AA3` |
| `--status-online-tint` | `rgba(22, 107, 55, 0.10)` | `rgba(34, 197, 94, 0.14)` |
| `--status-online-border` | `rgba(22, 107, 55, 0.28)` | `rgba(34, 197, 94, 0.35)` |
| `--status-offline-tint` | `rgba(185, 28, 28, 0.10)` | `rgba(239, 68, 68, 0.14)` |
| `--status-offline-border` | `rgba(185, 28, 28, 0.25)` | `rgba(239, 68, 68, 0.35)` |
| `--status-stale-tint` | `rgba(79, 93, 117, 0.10)` | `rgba(148, 163, 184, 0.14)` |
| `--status-stale-border` | `rgba(79, 93, 117, 0.28)` | `rgba(148, 163, 184, 0.35)` |
| `--status-warning` | `#9A4A08` | `#854D0E` |
| `--status-warning-tint` | `rgba(154, 74, 8, 0.10)` | `rgba(245, 179, 1, 0.14)` |
| `--status-warning-border` | `rgba(154, 74, 8, 0.28)` | `rgba(245, 179, 1, 0.35)` |
| `--status-info-tint` | `rgba(3, 105, 161, 0.10)` | `rgba(56, 189, 248, 0.14)` |
| `--status-info-border` | `rgba(3, 105, 161, 0.25)` | `rgba(56, 189, 248, 0.35)` |
| `--severity-critical-tint` | `rgba(185, 28, 28, 0.10)` | `rgba(239, 68, 68, 0.14)` |
| `--severity-high` | `#AE3A0A` | `#A8380A` |
| `--severity-high-tint` | `rgba(174, 58, 10, 0.10)` | `rgba(249, 115, 22, 0.14)` |
| `--severity-medium` | `#9A4A08` | `#854D0E` |
| `--severity-medium-tint` | `rgba(154, 74, 8, 0.10)` | `rgba(245, 179, 1, 0.14)` |
| `--severity-low-tint` | `rgba(3, 105, 161, 0.10)` | `rgba(56, 189, 248, 0.14)` |

Fonts changed from Inter Variable to Inter, and the mono font is now Geist Mono.
