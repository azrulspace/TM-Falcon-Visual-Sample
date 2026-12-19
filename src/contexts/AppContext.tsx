import React, { createContext, useContext, useMemo, useState, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import type { ClipStatus } from '@/components/evidence/clipStateMachine';
import { effectiveRole, isImpersonating, labelForRole, userForAccount } from '@/features/field/rules';
import { sessionStore } from '@/features/field/store';
import type { FieldUser, SessionRole } from '@/features/field/types';
import type { UserRole } from '@/lib/permissions';

interface AppContextType {
  /**
   * The label every role check reads. While an Admin views the system as another role, this is the
   * label of that role, so each page follows the role in use.
   */
  accountLabel: string | null;
  /** The account that signed in, whatever role it views the system as. */
  actualAccountLabel: string | null;
  setAccountLabel: (val: string | null) => void;
  /** The signed in user. */
  actualUser: FieldUser | null;
  /** The role viewed as, or null for the user's own role. */
  viewAsRole: SessionRole | null;
  /** The person and the role in use, written on every record history entry. */
  actor: { name: string; role: UserRole; label: string };
  impersonating: boolean;
  previewClipStatus: ClipStatus | null;
  setPreviewClipStatus: (status: ClipStatus | null) => void;
  selectedSite: string;
  setSelectedSite: (site: string) => void;
  previewDataMode: boolean;
  setPreviewDataMode: (val: boolean) => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [accountLabel, setAccountLabel] = useState<string | null>(
    () => localStorage.getItem("ds_account") || "Admin (sample)"
  );
  const [previewClipStatus, setPreviewClipStatus] = useState<ClipStatus | null>(null);
  const [selectedSite, setSelectedSiteState] = useState<string>(
    () => localStorage.getItem("falcon_selected_site") || "Teluk Panglima Garang"
  );
  const [previewDataMode, setPreviewDataModeState] = useState<boolean>(
    () => localStorage.getItem("falcon_preview_data_mode") === "true"
  );

  const session = useSyncExternalStore(sessionStore.subscribe, sessionStore.getSnapshot, sessionStore.getSnapshot);

  const updateAccountLabel = (val: string | null) => {
    if (val) {
      localStorage.setItem("ds_account", val);
    } else {
      localStorage.removeItem("ds_account");
    }
    // A new sign in or a sign out starts in the user's own role.
    if (val !== accountLabel) sessionStore.resetRole();
    setAccountLabel(val);
  };

  const setSelectedSite = (site: string) => {
    localStorage.setItem("falcon_selected_site", site);
    setSelectedSiteState(site);
  };

  const setPreviewDataMode = (val: boolean) => {
    localStorage.setItem("falcon_preview_data_mode", String(val));
    setPreviewDataModeState(val);
  };

  const actualUser = useMemo(() => userForAccount(accountLabel), [accountLabel]);
  const role = effectiveRole(actualUser, session.viewAsRole);
  const impersonating = isImpersonating(actualUser, session.viewAsRole);
  const roleLabel = !accountLabel ? null : impersonating ? labelForRole(role) : accountLabel;
  const actorLabel = accountLabel || 'Viewer (sample)';
  const actor = useMemo(() => ({ name: actualUser?.name ?? 'Viewer', role, label: actorLabel }), [actualUser, role, actorLabel]);

  return (
    <AppContext.Provider
      value={{
        accountLabel: roleLabel,
        actualAccountLabel: accountLabel,
        actualUser,
        viewAsRole: impersonating ? session.viewAsRole : null,
        actor,
        impersonating,
        setAccountLabel: updateAccountLabel,
        previewClipStatus,
        setPreviewClipStatus,
        selectedSite,
        setSelectedSite,
        previewDataMode,
        setPreviewDataMode,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useAppContext = () => {
  const context = useContext(AppContext);
  if (!context) throw new Error('useAppContext must be used within AppProvider');
  return context;
};
