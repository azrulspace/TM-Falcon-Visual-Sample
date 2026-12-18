/**
 * TM Falcon preset for Tailwind CSS v3. Generated from the TM Falcon design tokens. Do not edit by hand.
 *
 *   // tailwind.config.js
 *   module.exports = { presets: [require('./falcon-tailwind-v3.cjs')], content: [...] }
 */
const plugin = require('tailwindcss/plugin');

/** Keeps classes such as bg-primary/10 working with CSS variables. */
const token = (name) => `color-mix(in srgb, var(${name}) calc(<alpha-value> * 100%), transparent)`;

const typeScale = {
  64: 1.2, // Display 1
  56: 1.2, // Display 2
  48: 1.25, // Display 3
  40: 1.25, // Heading 1
  32: 1.3, // Heading 2
  28: 1.35, // Heading 3
  24: 1.35, // Heading 4
  20: 1.4, // Paragraph 1
  18: 1.45, // Paragraph 2
  16: 1.5, // Body 1
  14: 1.45, // Body 2
  12: 1.35, // Caption
  10: 1.3, // Label 1
  8: 1.25, // Label 2
};

module.exports = {
  darkMode: ['class', '.dark'],
  theme: {
    extend: {
      colors: {
        'background': token('--background'),
        'card': token('--card'),
        'popover': token('--popover'),
        'muted': token('--muted'),
        'secondary': token('--secondary'),
        'accent': token('--accent'),
        'segment-active': token('--segment-active'),
        'overlay': token('--bg_overlay'),
        'foreground': token('--foreground'),
        'card-foreground': token('--card-foreground'),
        'popover-foreground': token('--popover-foreground'),
        'secondary-foreground': token('--secondary-foreground'),
        'accent-foreground': token('--accent-foreground'),
        'muted-foreground': token('--muted-foreground'),
        'placeholder': token('--placeholder'),
        'disabled': token('--disabled'),
        'icon-default': token('--icon-default'),
        'icon-inactive': token('--icon-inactive'),
        'border': token('--border'),
        'border-strong': token('--border-strong'),
        'input': token('--input'),
        'ring': token('--ring'),
        'primary': token('--primary'),
        'link': token('--link'),
        'primary-foreground': token('--primary-foreground'),
        'destructive': token('--destructive'),
        'destructive-foreground': token('--destructive-foreground'),
        'error-solid': token('--bg_error_solid'),
        'sidebar': token('--sidebar'),
        'sidebar-foreground': token('--sidebar-foreground'),
        'sidebar-primary': token('--sidebar-primary'),
        'sidebar-primary-foreground': token('--sidebar-primary-foreground'),
        'sidebar-accent': token('--sidebar-accent'),
        'sidebar-accent-foreground': token('--sidebar-accent-foreground'),
        'sidebar-border': token('--sidebar-border'),
        'sidebar-ring': token('--sidebar-ring'),
        'status-online': token('--status-online'),
        'status-online-tint': token('--status-online-tint'),
        'status-online-border': token('--status-online-border'),
        'status-offline': token('--status-offline'),
        'status-offline-tint': token('--status-offline-tint'),
        'status-offline-border': token('--status-offline-border'),
        'status-stale': token('--status-stale'),
        'status-stale-tint': token('--status-stale-tint'),
        'status-stale-border': token('--status-stale-border'),
        'status-warning': token('--status-warning'),
        'status-warning-tint': token('--status-warning-tint'),
        'status-warning-border': token('--status-warning-border'),
        'status-info': token('--status-info'),
        'status-info-tint': token('--status-info-tint'),
        'status-info-border': token('--status-info-border'),
        'severity-critical': token('--severity-critical'),
        'severity-critical-tint': token('--severity-critical-tint'),
        'severity-high': token('--severity-high'),
        'severity-high-tint': token('--severity-high-tint'),
        'severity-medium': token('--severity-medium'),
        'severity-medium-tint': token('--severity-medium-tint'),
        'severity-low': token('--severity-low'),
        'severity-low-tint': token('--severity-low-tint'),
        'category-purple': token('--category-purple'),
        'category-blue': token('--category-blue'),
        'category-teal': token('--category-teal'),
        'category-aqua': token('--category-aqua'),
        'category-orange': token('--category-orange'),
        'category-amber': token('--category-amber'),
        'category-slate': token('--category-slate'),
        'category-green': token('--category-green'),
        'category-red': token('--category-red'),
      },
      borderColor: { DEFAULT: 'var(--border)' },
      ringColor: { DEFAULT: 'var(--ring)' },
      borderRadius: { sm: '4px', md: 'var(--radius-control)', lg: 'var(--radius-panel)' },
      boxShadow: { xs: 'var(--shadow_xs)', overlay: 'var(--overlay-shadow)' },
      fontFamily: { sans: 'var(--font-sans)', mono: 'var(--font-mono)' },
    },
  },
  plugins: [
    plugin(({ addUtilities }) => {
      addUtilities(
        Object.fromEntries(
          Object.entries(typeScale).map(([size, lineHeight]) => [
            `.type-${size}`,
            { fontSize: `${Number(size) / 16}rem`, lineHeight: String(lineHeight) },
          ]),
        ),
      );
    }),
  ],
};
