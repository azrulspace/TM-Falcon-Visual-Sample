/** Adapter used when no asset service exists (production today): nothing is listed and writes are refused. */
import { ASSET_MESSAGES } from './config.ts';
import { AssetsError } from './rules.ts';
import type { AssetsApi, AssetsSnapshot } from './types.ts';

const empty: AssetsSnapshot = {
  revision: 0,
  assets: [],
  cables: [],
  assetById: new Map(),
  cableById: new Map(),
  protections: [],
  categories: [],
  featureStates: [],
  imports: [],
  audit: [],
};
const unavailable = () => Promise.reject(new AssetsError('failure', ASSET_MESSAGES.notAvailable));

export const readOnlyAssetsApi: AssetsApi = {
  available: false,
  subscribe: () => () => {},
  getSnapshot: () => empty,
  createAsset: unavailable,
  updateAsset: unavailable,
  deleteAsset: unavailable,
  restoreAsset: unavailable,
  updateCable: unavailable,
  deleteCable: unavailable,
  restoreCable: unavailable,
  createProtection: unavailable,
  updateProtection: unavailable,
  deleteProtection: unavailable,
  restoreProtection: unavailable,
  saveCategory: unavailable,
  saveFeatureState: unavailable,
  deleteFeatureState: unavailable,
  runImport: unavailable,
  cancelImport: unavailable,
  simulateRead: () => Promise.resolve(),
  setRole: () => {},
  resetToSeed: () => {},
  injectFailure: () => {},
};
