/**
 * Staging sized base data (assets file A1, section 2). Generated the same way on every load and
 * never written to storage. Some labels carry a hyphen because the staging data does: the two
 * feature state names, the joint cable codes and the roller codes.
 */
import { initialPoles } from '../../data/poles.ts';
import { DEFAULT_SITE_ID } from '../sites/config.ts';
import { BUKIT_RAJA_SITE_ID, buildSitesSeed } from '../sites/seed.ts';
import type { Asset, Cable, Category, FeatureState, ImportJob, PassiveProtection } from './types.ts';

export const SEED_UPDATED_AT = '2026-11-23T09:51:00+08:00';

export const SEED_CATEGORIES: Category[] = [
  { code: 'RT', kind: 'Asset', name: 'Remote Terminal', colour: 'purple', icon: 'server' },
  { code: 'FDC', kind: 'Asset', name: 'Fiber Distribution Cabinet', colour: 'blue', icon: 'archive' },
  { code: 'FDP', kind: 'Asset', name: 'Fiber Distribution Point', colour: 'teal', icon: 'circleDot' },
  { code: 'FCBL', kind: 'Cable', name: 'Feeder Cable', colour: 'aqua', icon: 'cable' },
  { code: 'FDCBL', kind: 'Cable', name: 'Distribution Cable', colour: 'orange', icon: 'cable' },
  { code: 'JNT', kind: 'Cable', name: 'Joint Cable', colour: 'amber', icon: 'gitMerge' },
  { code: 'TRUNK', kind: 'Cable', name: 'Trunk Cable', colour: 'slate', icon: 'route' },
  { code: 'ROL', kind: 'Passive protection', name: 'Roller', colour: 'green', icon: 'cylinder' },
];

export const SEED_FEATURE_STATES: FeatureState[] = [
  { code: 'ASB', name: 'As-Built / In Service', order: 1 },
  { code: 'UC', name: 'Under Construction', order: 2 },
  { code: 'MOD', name: 'Modification', order: 3 },
  { code: 'PAD', name: 'As Designed', order: 4 },
  { code: 'PPF', name: 'Proposed / Planned', order: 5 },
  { code: 'PAB', name: 'Planned As-Built', order: 6 },
  { code: 'T11', name: 'TEST', order: 7 },
  { code: 'T1111', name: 'trying', order: 999 },
];

/** Records per site and per feature state, matching staging. */
export const SEED_TOTALS = {
  sites: [
    { siteId: BUKIT_RAJA_SITE_ID, prefix: 'BRA', assets: 7052, cables: 15658 },
    { siteId: DEFAULT_SITE_ID, prefix: 'TPG', assets: 2597, cables: 5542 },
  ],
  assetStates: { ASB: 5399, MOD: 39, PAD: 61, PPF: 4148, PAB: 2 } as Record<string, number>,
  cableStates: { ASB: 10965, UC: 49, MOD: 21, PAD: 272, PPF: 9841 } as Record<string, number>,
};

/** Small deterministic random generator (mulberry32). */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/** Stable 32 bit hash of a text. */
export function hashText(text: string): number {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) hash = Math.imul(hash ^ text.charCodeAt(index), 16777619);
  return hash >>> 0;
}

/** Id in the familiar eight, four, four, four, twelve shape, made from a kind and a number. */
export function seededId(kind: string, index: number): string {
  const hex = (value: number, length: number) => value.toString(16).padStart(length, '0').slice(-length);
  const first = hashText(`${kind}:${index}`);
  const second = hashText(`${index}:${kind}`);
  return [hex(first, 8), hex(second >>> 16, 4), `4${hex(second, 3)}`, `a${hex(first >>> 4, 3)}`, hex(index, 12)].join('-');
}

const pad = (value: number, length: number) => String(value).padStart(length, '0');

/** A shuffled list holding each code as often as asked, with empty entries for the rest. */
function statePool(counts: Record<string, number>, total: number, random: () => number): Array<string | null> {
  const pool: Array<string | null> = Object.entries(counts).flatMap(([code, count]) => Array<string>(Math.max(0, count)).fill(code));
  while (pool.length < total) pool.push(null);
  for (let index = pool.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    [pool[index], pool[other]] = [pool[other], pool[index]];
  }
  return pool;
}

function siteCentres(): Map<string, { lat: number; lng: number }> {
  return new Map(buildSitesSeed(new Date(0)).sites.map((site) => [site.id, { lat: site.lat, lng: site.lng }]));
}

const round6 = (value: number) => Math.round(value * 1e6) / 1e6;

interface AssetDraft {
  code: string;
  categoryCode: string;
  siteId: string;
  parentCode: string | null;
  fixedState?: string;
}

function siteAssetDrafts(prefix: string, siteId: string, total: number): AssetDraft[] {
  const terminals = Math.round(total * 0.02);
  const cabinets = Math.round(total * 0.08);
  const mains = Math.ceil(cabinets / 2);
  const subs = cabinets - mains;
  const points = total - terminals - cabinets;
  const drafts: AssetDraft[] = [];
  for (let index = 1; index <= terminals; index += 1) drafts.push({ code: `${prefix}_RT${pad(index, 3)}`, categoryCode: 'RT', siteId, parentCode: null });
  for (let index = 1; index <= mains; index += 1) {
    drafts.push({ code: `${prefix}_C${pad(index, 3)}`, categoryCode: 'FDC', siteId, parentCode: null });
    if (index <= subs) drafts.push({ code: `${prefix}_C${pad(index, 3)}A`, categoryCode: 'FDC', siteId, parentCode: `${prefix}_C${pad(index, 3)}` });
  }
  for (let sub = 1; sub <= subs; sub += 1) {
    const parent = `${prefix}_C${pad(sub, 3)}A`;
    const count = Math.floor(points / subs) + (sub <= points % subs ? 1 : 0);
    let number = 0;
    for (let index = 0; index < count; index += 1) {
      number += 1;
      // The first sub cabinet of Bukit Raja has no third distribution point in staging.
      if (prefix === 'BRA' && sub === 1 && number === 3) number += 1;
      drafts.push({ code: `${parent}_DP${pad(number, 4)}`, categoryCode: 'FDP', siteId, parentCode: parent });
    }
  }
  return drafts;
}

/** The first rows of Bukit Raja carry the feature states staging shows. */
function stagingState(code: string): string | undefined {
  if (code === 'BRA_C001') return 'PAD';
  if (code === 'BRA_C001A') return 'MOD';
  const match = code.match(/^BRA_C001A_DP(\d{4})$/);
  if (!match) return undefined;
  const number = Number(match[1]);
  if (number <= 11) return 'PPF';
  return number <= 13 ? 'ASB' : undefined;
}

export function generateAssets(): Asset[] {
  const random = seededRandom(20261123);
  const centres = siteCentres();
  const drafts = SEED_TOTALS.sites.flatMap((site) => siteAssetDrafts(site.prefix, site.siteId, site.assets));
  const remaining = { ...SEED_TOTALS.assetStates };
  for (const draft of drafts) {
    draft.fixedState = stagingState(draft.code);
    if (draft.fixedState) remaining[draft.fixedState] -= 1;
  }
  const pool = statePool(remaining, drafts.filter((draft) => !draft.fixedState).length, random);
  const idByCode = new Map(drafts.map((draft, index) => [draft.code, seededId('asset', index + 1)]));
  // Tag links and risk reviews were saved against the pole identifiers, so the first assets of
  // Teluk Panglima Garang in code order carry those ids and keep their tags and risk.
  // The ids with seeded tags come first, so tagged assets sit on the first page.
  const tagged = (id: string) => Number(/^TGP_P00[1-7]$/.test(id));
  const keptIds = initialPoles.map((pole) => pole.identifier).sort((a, b) => tagged(b) - tagged(a) || (a < b ? -1 : 1));
  drafts
    .filter((draft) => draft.siteId === DEFAULT_SITE_ID)
    .sort((a, b) => (a.code < b.code ? -1 : 1))
    .slice(0, keptIds.length)
    .forEach((draft, index) => idByCode.set(draft.code, keptIds[index]));
  let next = 0;
  return drafts.map((draft) => {
    const centre = centres.get(draft.siteId)!;
    const lat = round6(centre.lat + (random() - 0.5) * 0.03);
    const lng = round6(centre.lng + (random() - 0.5) * 0.04);
    return {
      id: idByCode.get(draft.code)!,
      code: draft.code,
      name: draft.code,
      categoryCode: draft.categoryCode,
      siteId: draft.siteId,
      parentId: draft.parentCode ? idByCode.get(draft.parentCode)! : null,
      featureStateCode: draft.fixedState ?? pool[next++],
      ...(draft.code === 'BRA_C001' ? { lat: 3.064709, lng: 101.452064 } : { lat, lng }),
      note: '',
      updatedAt: SEED_UPDATED_AT,
      deleted: false,
    };
  });
}

/** Joint cables staging lists first: route code and how many rows carry it. */
const STAGING_JOINTS: Array<{ code: string; rows: number }> = [
  { code: 'BRA-KLG 144C_J_A', rows: 1 },
  { code: 'BRA-SAL 192C_A', rows: 6 },
  { code: 'BRA-SAL 96C_J_A', rows: 5 },
  { code: 'BRA-SKU 192C_A', rows: 4 },
];

interface CableDraft {
  code: string;
  categoryCode: string;
  siteId: string;
  spanLabel: string | null;
  lengthM: number | null;
  staging: boolean;
}

function siteCableDrafts(prefix: string, siteId: string, total: number): CableDraft[] {
  const drafts: CableDraft[] = [];
  if (prefix === 'BRA') {
    for (const joint of STAGING_JOINTS) {
      for (let index = 0; index < joint.rows; index += 1) drafts.push({ code: joint.code, categoryCode: 'JNT', siteId, spanLabel: null, lengthM: null, staging: true });
    }
  }
  const joints = Math.round(total * 0.04) - drafts.length;
  const trunks = Math.round(total * 0.01);
  const feeders = Math.round(total * 0.15);
  const distribution = total - drafts.length - joints - trunks - feeders;
  const plain = (category: string, tag: string, count: number) => {
    for (let index = 1; index <= count; index += 1) drafts.push({ code: `${prefix}_${tag}${pad(index, 4)}`, categoryCode: category, siteId, spanLabel: null, lengthM: null, staging: false });
  };
  plain('JNT', 'J', joints);
  plain('TRUNK', 'T', trunks);
  plain('FCBL', 'F', feeders);
  for (let index = 0; index < distribution; index += 1) {
    const cabinet = Math.floor(index / 12) + 1;
    const span = (index % 12) + 1;
    const staged = prefix === 'BRA' && cabinet === 1 && (span === 6 || span === 2);
    drafts.push({
      code: `${prefix}_C${pad(cabinet, 3)}A_FD${span}`,
      categoryCode: 'FDCBL',
      siteId,
      spanLabel: `FD${span}`,
      lengthM: staged && span === 6 ? 510.6 : null,
      staging: false,
    });
  }
  return drafts;
}

/**
 * The two distribution cables of Teluk Panglima Garang that carry rollers, with the code, source id
 * and length staging shows. Both run along Jalan Manggis and pass camera DEV-001.
 */
const JALAN_MANGGIS_CABLES: ReadonlyArray<{ replaces: string; code: string; sourceId: string; lengthM: number | null; path: Array<[number, number]> }> = [
  { replaces: 'TPG_C016A_FD1', code: 'FD1', sourceId: '832475001', lengthM: 135.6, path: [[101.468205, 2.923637], [101.469425, 2.923622]] },
  { replaces: 'TPG_C016A_FD4', code: 'FD4', sourceId: '832475015', lengthM: null, path: [[101.4656, 2.92366], [101.46714, 2.92364], [101.468205, 2.923641], [101.469, 2.92363]] },
];

export function generateCables(): Cable[] {
  const random = seededRandom(796423616);
  const drafts = SEED_TOTALS.sites.flatMap((site) => siteCableDrafts(site.prefix, site.siteId, site.cables));
  const pool = statePool(SEED_TOTALS.cableStates, drafts.filter((draft) => !draft.staging).length, random);
  let next = 0;
  const cables = drafts.map((draft, index): Cable => ({
    id: seededId('cable', index + 1),
    code: draft.code,
    name: draft.code,
    categoryCode: draft.categoryCode,
    className: draft.staging || random() < 0.7 ? null : random() < 0.5 ? 'Aerial' : 'Underground',
    siteId: draft.siteId,
    featureStateCode: draft.staging ? null : pool[next++],
    sourceId: String(796423616 + index * 7),
    note: '',
    updatedAt: SEED_UPDATED_AT,
    deleted: false,
    spanLabel: draft.spanLabel,
    lengthM: draft.lengthM,
    homeSiteId: draft.siteId,
  }));
  for (const { replaces, ...known } of JALAN_MANGGIS_CABLES) {
    const index = cables.findIndex((cable) => cable.code === replaces);
    // The feature state moves to another cable, so the totals per state stay as staging has them.
    const inService = cables.findIndex((cable, at) => at > index && cable.siteId === DEFAULT_SITE_ID && cable.featureStateCode === 'ASB');
    if (cables[index].featureStateCode !== 'ASB') cables[inService] = { ...cables[inService], featureStateCode: cables[index].featureStateCode };
    cables[index] = { ...cables[index], ...known, name: known.code, className: null, featureStateCode: 'ASB' };
  }
  return cables;
}

/** Roller codes keep the staging form: the category code, a hyphen and four digits. */
export const protectionCode = (typeCode: string, number: number) => `${typeCode}-${pad(number, 4)}`;

/** Where the rollers of staging stand: at camera DEV-001, and further along Jalan Manggis. */
const AT_CAMERA = { lat: 2.923637, lng: 101.468205 };
/** A little north of the camera, so rollers at one place keep the order staging lists them in. */
const beside = (metres: number) => ({ ...AT_CAMERA, lat: AT_CAMERA.lat + metres / 110_574 });

/**
 * The five rollers staging lists, then the two older test rollers of Bukit Raja, which staging does
 * not list any more. They stay as deleted records, so their codes are never used again.
 */
export function seedProtections(cables: Cable[], pointOn: (cable: Cable) => { lat: number; lng: number }): PassiveProtection[] {
  const roller = (
    number: number,
    cableCode: string,
    lengthM: number,
    installedAt: string,
    note: string,
    more: Partial<Pick<PassiveProtection, 'lat' | 'lng' | 'addedAt' | 'updatedAt' | 'deleted'>>,
  ): PassiveProtection => {
    const cable = cables.find((item) => item.code === cableCode)!;
    return {
      id: seededId('protection', number),
      code: protectionCode('ROL', number),
      typeCode: 'ROL',
      siteId: cable.siteId,
      cableId: cable.id,
      spanLabel: cable.spanLabel!,
      lengthM,
      installedAt,
      ...pointOn(cable),
      note,
      addedAt: more.addedAt ?? SEED_UPDATED_AT,
      addedBy: 'Admin',
      updatedAt: more.updatedAt ?? more.addedAt ?? SEED_UPDATED_AT,
      deleted: false,
      ...more,
    };
  };
  return [
    roller(4, 'FD1', 1.5, '2026-11-30', 'Testing BAC', { lat: 2.923624, lng: 101.46928, addedAt: '2026-12-01T09:23:00+08:00', updatedAt: '2026-12-08T08:36:00+08:00' }),
    roller(5, 'FD4', 20, '2026-12-08', 'New Roller installed', { ...beside(0.2), addedAt: '2026-12-08T14:26:00+08:00' }),
    roller(6, 'FD4', 3, '2026-12-14', '', { ...AT_CAMERA, addedAt: '2026-12-14T15:38:00+08:00' }),
    roller(7, 'FD4', 2, '2026-12-15', '', { lat: 2.923642, lng: 101.46702, addedAt: '2026-12-15T10:12:00+08:00' }),
    roller(8, 'FD4', 3, '2026-12-15', '', { ...beside(0.4), addedAt: '2026-12-15T15:20:00+08:00' }),
    roller(2, 'BRA_C001A_FD6', 1, '2026-11-19', 'Test', { deleted: true }),
    roller(3, 'BRA_C001A_FD2', 1, '2026-11-13', '', { deleted: true }),
  ];
}

/** The ten past imports staging lists, newest first. */
export function seedImports(): ImportJob[] {
  const rows: Array<[string, string, ImportJob['status'], number, number]> = [
    ['2026-11-26T13:36', 'BIG_NEPS_JNT_DATA_SB_BRA_TPG.zip', 'Completed', 11, 30],
    ['2026-11-25T16:24', 'BIG_NEPS_JNT_DATA_SB_BRA_TPG.zip', 'Completed', 11, 30],
    ['2026-11-25T16:22', 'BIG_NEPS_TRUNK_DATA_SB_BRA_TPG.zip', 'Completed', 0, 13],
    ['2026-11-25T16:10', 'BIG_NEPS_FDCBL_DATA_SB_BRA_TPG_line.zip', 'Cancelled', 0, 0],
    ['2026-11-25T16:03', 'BIG_NEPS_TRUNK_DATA_SB_BRA_TPG.zip', 'Failed', 0, 0],
    ['2026-11-25T15:49', 'BIG_NEPS_JNT_DATA_SB_BRA_TPG.zip', 'Failed', 0, 0],
    ['2026-11-25T15:48', 'BIG_NEPS_FDC_DATA_SB_BRA_TPG.zip', 'Failed', 0, 0],
    ['2026-11-25T15:47', 'BIG_NEPS_JNT_DATA_SB_BRA_TPG.zip', 'Cancelled', 0, 0],
    ['2026-11-25T15:47', 'BIG_NEPS_JNT_DATA_SB_BRA_TPG.zip', 'Cancelled', 0, 0],
    ['2026-11-25T15:44', 'Meeting Notes.zip', 'Cancelled', 0, 0],
  ];
  const reasons = ['Missing code', 'Unknown category', 'Geometry outside the site'];
  return rows.map(([at, file, status, unchanged, rejected], index) => ({
    id: seededId('import', index + 1),
    at: `${at}:00+08:00`,
    userName: 'Admin',
    fileNames: [file],
    status,
    added: 0,
    updated: 0,
    unchanged,
    rejected,
    rejectedRows: Array.from({ length: rejected }, (_, row) => ({ file, row: row * 3 + 2, code: row % 3 === 0 ? '' : `ROW_${pad(row + 1, 3)}`, reason: reasons[row % 3] })),
  }));
}
