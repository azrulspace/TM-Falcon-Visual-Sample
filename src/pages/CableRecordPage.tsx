import { useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { cableDeleteTarget } from '@/features/assets/actions';
import { CableEditDialog } from '@/features/assets/CableEditDialog';
import { ASSET_MESSAGES } from '@/features/assets/config';
import { cableLine } from '@/features/assets/geometry';
import { assetsApi, useAssetPermissions, useCable, useCategories, useFeatureStates, useSiteLabel } from '@/features/assets/hooks';
import { LineMap } from '@/features/assets/LineMap';
import { readImageryCategoryColour } from '@/features/assets/palette';
import { DetailCard, NotSet, RecordPage } from '@/features/assets/RecordPage';
import type { Cable } from '@/features/assets/types';
import { useSites } from '@/features/sites/hooks';
import { formatEventDate } from '@/lib/dateTime';

function CableDetails({ cable }: { cable: Cable }) {
  const category = useCategories().getCategory(cable.categoryCode);
  const { label } = useFeatureStates();
  const site = useSiteLabel();
  const { getSite } = useSites();
  const home = getSite(cable.homeSiteId) ?? getSite(cable.siteId);
  const lines = useMemo(
    () => (home ? [{ id: cable.id, points: cableLine(cable, home), colour: readImageryCategoryColour(category?.colour), width: 4 }] : []),
    [cable, home, category?.colour],
  );
  return (
    <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-2">
      <DetailCard
        title="Cable"
        columns={2}
        items={[
          { label: 'Code', value: <span className="font-mono">{cable.code}</span> },
          { label: 'Category', value: category?.name ?? cable.categoryCode },
          { label: 'Class', value: cable.className ?? <NotSet /> },
          { label: 'Site', value: site(cable.siteId) },
          { label: 'Feature state', value: cable.featureStateCode ? label(cable.featureStateCode) : <NotSet /> },
          { label: 'Threat', value: <NotSet /> },
          { label: 'Source id', value: <span className="font-mono">{cable.sourceId}</span> },
          { label: 'Note', value: cable.note || <NotSet /> },
          { label: 'Updated', value: formatEventDate(cable.updatedAt) },
        ]}
      />
      <section aria-label="Line" className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
        <h2 className="border-b border-border px-4 py-3 text-sm font-semibold text-foreground">Line</h2>
        <div className="p-4">
          <LineMap label={`Map of the line of ${cable.code}`} lines={lines} fitKey={cable.id} />
        </div>
      </section>
    </div>
  );
}

/** Cable detail with its line on the map (file A1, section 5). */
export default function CableRecordPage() {
  const { id } = useParams();
  const cable = useCable(id);
  const location = useLocation();
  const navigate = useNavigate();
  const { canEdit } = useAssetPermissions();
  // The list row action "Edit" opens the dialog on arrival.
  const [editing, setEditing] = useState(Boolean((location.state as { edit?: boolean } | null)?.edit));
  const close = () => {
    setEditing(false);
    if (location.state) navigate(location.pathname + location.search, { replace: true, state: null });
  };
  return (
    <>
      <RecordPage
        key={id}
        record={cable}
        parent={{ label: 'Cables', to: '/cables' }}
        notFound={ASSET_MESSAGES.cableNotFound}
        onEdit={() => setEditing(true)}
        deleteTarget={cableDeleteTarget}
        restore={(record) => assetsApi.restoreCable(record.id)}
      >
        {(record) => <CableDetails cable={record} />}
      </RecordPage>
      {cable && <CableEditDialog cable={cable} open={editing && canEdit && !cable.deleted} onClose={close} />}
    </>
  );
}
