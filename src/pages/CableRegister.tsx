import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Cable as CableIcon } from 'lucide-react';
import { cableDeleteTarget } from '@/features/assets/actions';
import { CABLE_CATEGORY_CODES } from '@/features/assets/config';
import { assetsApi, useCables } from '@/features/assets/hooks';
import { cablePath } from '@/features/assets/paths';
import { RegisterList, type RegisterColumn } from '@/features/assets/RegisterList';
import type { Cable } from '@/features/assets/types';

const restore = (cable: Cable) => assetsApi.restoreCable(cable.id);
const columns: RegisterColumn<Cable>[] = [
  {
    key: 'className',
    label: 'Class',
    sort: 'className',
    // The long dash is the empty value pattern of the other lists.
    render: (cable) => cable.className ?? <span className="text-muted-foreground" aria-label="Not set">{'—'}</span>,
  },
];

/** The Cable tab: base data lines. They are not added by hand and their shape cannot change. */
export default function CableRegister() {
  const navigate = useNavigate();
  const edit = useCallback((cable: Cable) => navigate(cablePath(cable.id), { state: { edit: true } }), [navigate]);
  return (
    <RegisterList
      tab="cable"
      intro="Every fibre cable on the map. The lines come from the network data, so their shape cannot change."
      noun={['cable', 'cables']}
      icon={CableIcon}
      categoryCodes={CABLE_CATEGORY_CODES}
      useRows={useCables}
      pathOf={cablePath}
      onEdit={edit}
      deleteTarget={cableDeleteTarget}
      restore={restore}
      extraColumns={columns}
      stateFilter
    />
  );
}
