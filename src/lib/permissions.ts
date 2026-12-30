import type { BackendCapabilities } from '../types/assets.ts';

export type UserRole = 'Admin' | 'System' | 'Operator' | 'Field' | 'Viewer';

export interface PolePermissions {
  role: UserRole;
  canRegister: boolean;
  registerDisabledReason?: string;
  canEdit: boolean;
  editDisabledReason?: string;
  canRelocate: boolean;
  relocateDisabledReason?: string;
  canDelete: boolean;
  deleteDisabledReason?: string;
  canBulkDelete: boolean;
  bulkDeleteDisabledReason?: string;
  canRestore: boolean;
  restoreDisabledReason?: string;
  canLinkDevice: boolean;
  linkDeviceDisabledReason?: string;
}

export interface DevicePermissions {
  role: UserRole;
  canRegisterDevice: boolean;
  registerDisabledReason?: string;
  canEditDevice: boolean;
  editDisabledReason?: string;
  canManageInstallation: boolean;
  manageInstallationDisabledReason?: string;
  canConfigureDevice: boolean;
  configureDisabledReason?: string;
  canRollbackConfig: boolean;
  rollbackDisabledReason?: string;
  canTriggerVendorSync: boolean;
  vendorSyncDisabledReason?: string;
  canResolveVendorConflict: boolean;
  resolveConflictDisabledReason?: string;
  canRunConnectionCheck: boolean;
  connectionCheckDisabledReason?: string;
  canDeleteDevice: boolean;
  deleteDisabledReason?: string;
  canBulkDeviceActions: boolean;
  bulkActionsDisabledReason?: string;
}

export const DEFAULT_BACKEND_CAPABILITIES: BackendCapabilities = {
  bulkDelete: false,
  restore: false,
  linkDevice: false,
  testFlag: false,
  deleteReasonPersisted: false,
  relocateReasonPersisted: false,
  serverImpactCheck: false,
  serverUniquenessCheck: false,
  siteBoundary: false,
  vendorSyncTrigger: false,
  vendorRemap: true,
  connectionCheck: true,
  deviceConfigSend: true,
  configVersionCompare: true,
  deviceDelete: false,
  deviceBulkActions: false,
};

export const PREVIEW_BACKEND_CAPABILITIES: BackendCapabilities = {
  bulkDelete: false,
  restore: true,
  linkDevice: false,
  testFlag: false,
  deleteReasonPersisted: true,
  relocateReasonPersisted: true,
  serverImpactCheck: false,
  serverUniquenessCheck: false,
  siteBoundary: false,
  vendorSyncTrigger: true,
  vendorRemap: true,
  connectionCheck: true,
  deviceConfigSend: true,
  configVersionCompare: true,
  deviceDelete: true,
  deviceBulkActions: true,
};

/**
 * Resolves user role from account label stored in AppContext.
 */
export function getRoleFromAccountLabel(accountLabel: string | null | undefined): UserRole {
  const norm = (accountLabel || '').toLowerCase();
  if (norm.includes('viewer') || norm.includes('read-only') || norm.includes('readonly')) return 'Viewer';
  if (norm.includes('system')) return 'System';
  if (norm.includes('operator')) return 'Operator';
  if (norm.includes('field')) return 'Field';
  return 'Admin';
}

export interface AssetMapPermissions {
  role: UserRole;
  canViewAssetMaps: boolean;
  viewDisabledReason?: string;
}

/**
 * Computes RBAC permissions for Asset Maps (same view access as Assets).
 */
export function getAssetMapPermissions(
  role: UserRole,
  overrideDenied = false
): AssetMapPermissions {
  if (overrideDenied) {
    return {
      role,
      canViewAssetMaps: false,
      viewDisabledReason: 'Your role cannot open Asset maps. Ask an Admin for access.',
    };
  }
  const canView = role === 'Admin' || role === 'System' || role === 'Operator' || role === 'Field';
  return {
    role,
    canViewAssetMaps: canView,
    viewDisabledReason: canView
      ? undefined
      : 'Your role cannot open Asset maps. Ask an Admin for access.',
  };
}

/**
 * Computes RBAC + backend capability permissions for Poles actions.
 */
export function getPolePermissions(
  role: UserRole,
  capabilities: BackendCapabilities = DEFAULT_BACKEND_CAPABILITIES
): PolePermissions {
  const isAdminOrSystem = role === 'Admin' || role === 'System';
  const canMutate = isAdminOrSystem || role === 'Operator';

  return {
    role,
    canRegister: canMutate,
    registerDisabledReason: canMutate
      ? undefined
      : 'Only an Admin or Operator can register poles.',
    canEdit: canMutate,
    editDisabledReason: canMutate
      ? undefined
      : 'Only an Admin or Operator can edit poles.',
    canRelocate: canMutate,
    relocateDisabledReason: canMutate
      ? undefined
      : 'Only an Admin or Operator can move poles.',
    canDelete: isAdminOrSystem,
    deleteDisabledReason: isAdminOrSystem
      ? undefined
      : 'Only an Admin can delete poles.',
    canBulkDelete: capabilities.bulkDelete && isAdminOrSystem,
    bulkDeleteDisabledReason: !capabilities.bulkDelete
      ? 'Not available yet. Delete each pole on its own.'
      : !isAdminOrSystem
      ? 'Only an Admin can delete several poles at once.'
      : undefined,
    canRestore: capabilities.restore && isAdminOrSystem,
    restoreDisabledReason: !capabilities.restore
      ? 'Not available yet. Deleted poles cannot be restored.'
      : !isAdminOrSystem
      ? 'Only an Admin can restore poles.'
      : undefined,
    canLinkDevice: capabilities.linkDevice && canMutate,
    linkDeviceDisabledReason: !capabilities.linkDevice
      ? 'Not available yet. Open the device and install it on this pole.'
      : !canMutate
      ? 'Your role cannot install devices.'
      : undefined,
  };
}

/**
 * Computes RBAC + backend capability permissions for Devices & Vendor discovery actions.
 */
export function getDevicePermissions(
  role: UserRole,
  capabilities: BackendCapabilities = DEFAULT_BACKEND_CAPABILITIES
): DevicePermissions {
  const isAdminOrSystem = role === 'Admin' || role === 'System';
  const canOperate = isAdminOrSystem || role === 'Operator';

  const configEnabled = capabilities.deviceConfigSend !== false;
  const checkEnabled = capabilities.connectionCheck !== false;
  const remapEnabled = capabilities.vendorRemap !== false;
  const vendorSyncEnabled = Boolean(capabilities.vendorSyncTrigger);
  const deleteEnabled = Boolean(capabilities.deviceDelete);
  const bulkEnabled = Boolean(capabilities.deviceBulkActions);

  return {
    role,
    canRegisterDevice: canOperate,
    registerDisabledReason: canOperate
      ? undefined
      : 'Only an Admin or Operator can register devices.',
    canEditDevice: canOperate,
    editDisabledReason: canOperate
      ? undefined
      : 'Only an Admin or Operator can edit devices.',
    canManageInstallation: canOperate,
    manageInstallationDisabledReason: canOperate
      ? undefined
      : 'Only an Admin or Operator can install or remove devices.',
    canConfigureDevice: configEnabled && canOperate,
    configureDisabledReason: !configEnabled
      ? 'Not available yet. Settings cannot be sent to devices.'
      : !canOperate
      ? 'Your role cannot change device settings.'
      : undefined,
    canRollbackConfig: configEnabled && isAdminOrSystem,
    rollbackDisabledReason: !configEnabled
      ? 'Not available yet. Earlier settings cannot be restored.'
      : !isAdminOrSystem
      ? 'Only an Admin can restore earlier settings.'
      : undefined,
    canTriggerVendorSync: vendorSyncEnabled && canOperate,
    vendorSyncDisabledReason: !vendorSyncEnabled
      ? 'Not available yet. Use Reload list to see the latest devices.'
      : !canOperate
      ? 'Your role cannot start a search for new devices.'
      : undefined,
    canResolveVendorConflict: remapEnabled && isAdminOrSystem,
    resolveConflictDisabledReason: !remapEnabled
      ? 'Not available yet. Serial number conflicts cannot be fixed here.'
      : !isAdminOrSystem
      ? 'Only an Admin can fix serial number conflicts.'
      : undefined,
    canRunConnectionCheck: checkEnabled && canOperate,
    connectionCheckDisabledReason: !checkEnabled
      ? 'Not available yet. The connection cannot be checked.'
      : !canOperate
      ? 'Your role cannot check the connection.'
      : undefined,
    canDeleteDevice: deleteEnabled && isAdminOrSystem,
    deleteDisabledReason: !deleteEnabled
      ? 'Not available yet. Set the lifecycle to Retired instead.'
      : !isAdminOrSystem
      ? 'Only an Admin can delete devices.'
      : undefined,
    canBulkDeviceActions: bulkEnabled && isAdminOrSystem,
    bulkActionsDisabledReason: !bulkEnabled
      ? 'Not available yet. Change each device on its own.'
      : !isAdminOrSystem
      ? 'Only an Admin can change several devices at once.'
      : undefined,
  };
}

export interface LivePermissions {
  role: UserRole;
  canWatchLive: boolean;
  watchDisabledReason?: string;
  canUseTalk: boolean;
  talkDisabledReason?: string;
  canUsePtz: boolean;
  ptzDisabledReason?: string;
  canTakeSnapshot: boolean;
  snapshotDisabledReason?: string;
}

/**
 * Computes RBAC + backend capability permissions for Live View actions.
 * Watching live video, using Talk, and using pan/tilt are separate permissions.
 */
export function getLivePermissions(
  role: UserRole,
  capabilities: BackendCapabilities = DEFAULT_BACKEND_CAPABILITIES
): LivePermissions {
  void capabilities;
  const isAdminOrSystem = role === 'Admin' || role === 'System';
  const isOperator = role === 'Operator';
  const canWatch = isAdminOrSystem || isOperator || role === 'Field';
  const canInteract = isAdminOrSystem || isOperator;

  return {
    role,
    canWatchLive: canWatch,
    watchDisabledReason: canWatch
      ? undefined
      : 'Permission denied: your role cannot watch live video.',
    canUseTalk: canInteract,
    talkDisabledReason: canInteract
      ? undefined
      : 'Permission denied: only an Admin or Operator can talk through the camera.',
    canUsePtz: canInteract,
    ptzDisabledReason: canInteract
      ? undefined
      : 'Permission denied: only an Admin or Operator can move the camera.',
    canTakeSnapshot: canWatch,
    snapshotDisabledReason: canWatch
      ? undefined
      : 'Permission denied: your role cannot take snapshots.',
  };
}

/** Row actions of the Event inbox table. A Viewer opens events and nothing else. */
export function getEventRowPermissions(role: UserRole) {
  return { canUseRowActions: role !== 'Viewer' };
}
