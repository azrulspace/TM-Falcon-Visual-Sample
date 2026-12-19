/** The light and dark theme on `<html>`, the same switch `index.html` makes before the app loads. */
export type Theme = 'light' | 'dark';

export function currentTheme(): Theme {
  const root = document.documentElement;
  return root.classList.contains('theme_dark') || root.classList.contains('dark') ? 'dark' : 'light';
}

/** Sets the theme classes and remembers the choice in `ds_theme`. */
export function applyTheme(theme: Theme) {
  const root = document.documentElement;
  root.classList.remove('theme_light', 'theme_dark', 'dark');
  root.classList.add(`theme_${theme}`);
  if (theme === 'dark') root.classList.add('dark');
  root.setAttribute('data-theme', theme);
  try {
    localStorage.setItem('ds_theme', theme);
  } catch {
    // Private mode: the theme still applies to this page.
  }
}
