export type RuleName = 'hexColor' | 'tailwindPalette' | 'primitive' | 'tokenOpacity' | 'darkVariant' | 'fontSize' | 'fontFamily' | 'glass';
export type Counts = Record<string, Partial<Record<string, number>>>;
export const RULES: Record<RuleName, [RegExp, string]>;
export function scan(): Counts;
export function tokensHash(): string;
export function readBaseline(): { tokensSha256: string; files: Counts };
export function findViolations(now?: Counts, allowed?: Counts): string[];
export function findForbiddenPackages(): string[];
