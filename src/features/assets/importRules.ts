/** The simulated NEPS import: what a file name says and the deterministic review counts. */
import { ASSET_CATEGORY_CODES, ASSET_CFG, ASSET_MESSAGES, CABLE_CATEGORY_CODES } from './config.ts';
import { hashText, seededRandom } from './mockData.ts';
import type { ImportFileResult, RejectedRow } from './types.ts';

const LAYERS: readonly string[] = [...ASSET_CATEGORY_CODES, ...CABLE_CATEGORY_CODES];
const NOT_SITE_CODES = new Set(['BIG', 'NEPS', 'DATA', 'SB', ...LAYERS]);
const REASONS = ['Missing code', 'Unknown category', 'Geometry outside the site'] as const;

export interface ZipName {
  layer: string | null;
  siteCodes: string[];
}

/** Reads the layer and the site codes from a name such as BIG_NEPS_JNT_DATA_SB_BRA_TPG.zip. */
export function parseZipName(name: string): ZipName {
  const tokens = name.replace(/\.zip$/i, '').split('_');
  const layers = tokens.filter((token) => LAYERS.includes(token));
  return {
    layer: layers.length === 1 ? layers[0] : null,
    siteCodes: tokens.filter((token) => /^[A-Z]{3}$/.test(token) && !NOT_SITE_CODES.has(token)),
  };
}

/** The first rule the chosen files break, or nothing. */
export function validateZips(files: Array<{ name: string; size: number }>): string | undefined {
  if (files.some((file) => !/\.zip$/i.test(file.name))) return ASSET_MESSAGES.zipOnly;
  if (files.length > ASSET_CFG.importMaxFiles) return ASSET_MESSAGES.tooManyZips;
  if (files.reduce((total, file) => total + file.size, 0) > ASSET_CFG.importMaxTotalBytes) return ASSET_MESSAGES.zipsTooLarge;
  // The prototype reads no shapefiles: a name must say which single layer and site it holds.
  if (files.some((file) => !parseZipName(file.name).layer || !parseZipName(file.name).siteCodes.length)) return ASSET_MESSAGES.oneShapefile;
  return undefined;
}

export const siteCodesOf = (fileNames: string[]) => [...new Set(fileNames.flatMap((name) => parseZipName(name).siteCodes))];

/** The same file name always gives the same counts and rejected rows. */
export function reviewFile(name: string): ImportFileResult & { rejectedRows: RejectedRow[] } {
  const random = seededRandom(hashText(name));
  const between = (min: number, max: number) => min + Math.floor(random() * (max - min + 1));
  const result = { name, layer: parseZipName(name).layer ?? '', added: between(0, 6), updated: between(0, 4), unchanged: between(5, 30), rejected: between(0, 8) };
  const rejectedRows = Array.from({ length: result.rejected }, (_, index) => {
    const reason = REASONS[between(0, REASONS.length - 1)];
    return { file: name, row: index * 4 + between(2, 5), code: reason === 'Missing code' ? '' : `ROW_${String(index + 1).padStart(3, '0')}`, reason };
  });
  return { ...result, rejectedRows };
}
