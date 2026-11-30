/** Pure colour helpers: hex input, relative luminance and contrast (WCAG). */

/** Accepts three or six hex digits after the hash. Returns six upper case digits, or null. */
export function normalizeHex(text: string): string | null {
  const match = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(text.trim());
  if (!match) return null;
  const digits = match[1].length === 3 ? [...match[1]].map((digit) => digit + digit).join('') : match[1];
  return `#${digits.toUpperCase()}`;
}

export function luminance(hex: string): number {
  const value = normalizeHex(hex);
  if (!value) return 0;
  const [red, green, blue] = [1, 3, 5].map((start) => {
    const channel = parseInt(value.slice(start, start + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

export function contrastRatio(first: string, second: string): number {
  const [high, low] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (high + 0.05) / (low + 0.05);
}

/** Whether a light or a dark mark reads better on this colour. White contrast against black contrast. */
export function readableOn(hex: string): 'light' | 'dark' {
  const value = luminance(hex);
  return 1.05 / (value + 0.05) >= (value + 0.05) / 0.05 ? 'light' : 'dark';
}
