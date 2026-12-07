/** Date and time input values in MYT (UTC+8), so the form reads the same in every browser. */
const MYT_OFFSET_MS = 8 * 60 * 60 * 1000;

/** "2026-12-07T10:15" in MYT, for a datetime-local input. */
export function toMytInput(date: Date): string {
  return new Date(date.getTime() + MYT_OFFSET_MS).toISOString().slice(0, 16);
}

/** The instant of a datetime-local value read as MYT, or an empty string. */
export function fromMytInput(value: string): string {
  if (!value) return '';
  const date = new Date(`${value}:00+08:00`);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString();
}
