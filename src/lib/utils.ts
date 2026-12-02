export { cn } from "cn";

/**
 * Normalizes all entity IDs to production hyphenated format:
 * EVT-0001, DEV-011, AST-070, CBL-002, CBL-SPN-041
 */
export function formatId(id: string | null | undefined): string {
  if (!id) return '';
  // Preserve site-prefixed asset codes with underscore per staging (e.g. TPG_F001, TPG_C001, TPG_F999-0033, TGP_P010, BRA_F001)
  if (/^(TPG|TGP|BRA|KLG|SHA)_/i.test(id)) return id;
  return id.replace(/_/g, '-');
}

/** The empty value placeholder used in tables and detail cards (the existing dash). */
export const EMPTY_VALUE = '\u2014';
