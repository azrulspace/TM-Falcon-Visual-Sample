import { useMemo, useRef } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { AccessDenied } from '@/components/common/AccessDenied';
import { RecordHeader } from '@/components/common/RecordHeader';
import { TableError } from '@/components/common/TableParts';
import { Skeleton } from '@/components/ui/skeleton';
import { useAppContext } from '@/contexts/AppContext';
import { useToast } from '@/contexts/ToastContext';
import { ASSET_MESSAGES, PROTECTION_CABLE_CODE } from '@/features/assets/config';
import { cableLine, closestOnLine } from '@/features/assets/geometry';
import { assetsApi, useAssetsLoad, useAssetsSnapshot } from '@/features/assets/hooks';
import { ProtectionForm } from '@/features/assets/ProtectionForm';
import type { PassiveProtection } from '@/features/assets/types';
import { deterrentApi, useDeterrent } from '@/features/deterrent/store';
import { PREVENTIVE_MESSAGES } from '@/features/preventive/config';
import { ANIMAL_HOME, REQUESTS_PATH, requestPath, SCHEDULE_PATH } from '@/features/preventive/paths';
import { canTakeAction, todayMyt } from '@/features/preventive/rules';
import { preventiveApi, usePreventive } from '@/features/preventive/store';
import type { InstallationRequest } from '@/features/preventive/types';
import { useSites } from '@/features/sites/hooks';
import { getServerNow } from '@/lib/dateTime';
import { getRoleFromAccountLabel } from '@/lib/permissions';

function RecordForm({ request }: { request: InstallationRequest }) {
  const navigate = useNavigate();
  const { addToast } = useToast();
  const { cables } = useAssetsSnapshot();
  const { getSite } = useSites();
  // Keeps the signed in role on the roller records, which get the first inspection on save.
  useDeterrent();
  const today = todayMyt(getServerNow());
  // A retry after a later step failed must not add the same protection again.
  const added = useRef<PassiveProtection | null>(null);

  // The form starts on the distribution span nearest to the event.
  const start = useMemo(() => {
    let best: { cableId: string; lat: number; lng: number; metres: number } | null = null;
    for (const cable of cables) {
      const home = getSite(cable.homeSiteId) ?? getSite(cable.siteId);
      if (cable.deleted || cable.siteId !== request.siteId || cable.categoryCode !== PROTECTION_CABLE_CODE || !home) continue;
      const point = closestOnLine(cableLine(cable, home), request);
      if (!best || point.metres < best.metres) best = { cableId: cable.id, ...point };
    }
    return { siteId: request.siteId, installedAt: request.plannedFor! > today ? today : request.plannedFor!, ...(best && { cableId: best.cableId, lat: best.lat, lng: best.lng }) };
    // The start values are read once. Later changes in the register must not move the form.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <ProtectionForm
      start={start}
      submitLabel="Record installation"
      onSubmit={async (input) => {
        const roller = added.current ?? (await assetsApi.createProtection(input));
        added.current = roller;
        await preventiveApi.actOnRequest(request.id, 'record', { record: { rollerCode: roller.code, protectionId: roller.id } });
        await deterrentApi.recordInstalled(roller.id, roller.installedAt);
        addToast('success', `Recorded ${roller.code}. ${request.id} is completed.`);
        navigate(requestPath(request.id), { replace: true });
      }}
      onCancel={() => navigate(SCHEDULE_PATH)}
    />
  );
}

/** Record the protection that was installed for an approved request. Saving completes the request. */
export default function RecordInstallationPage() {
  const { requestId } = useParams();
  const role = getRoleFromAccountLabel(useAppContext().accountLabel);
  const request = usePreventive().requests.find((item) => item.id === requestId);
  const load = useAssetsLoad();
  const title = `Record installation for ${requestId}`;

  if (!request) return <Navigate to={REQUESTS_PATH} replace />;
  if (request.stage !== 'Approved') return <Navigate to={requestPath(request.id)} replace />;
  if (!canTakeAction(role, request, 'record')) return <AccessDenied pageTitle={title} message={PREVENTIVE_MESSAGES.forbidden} />;
  if (load.status === 'loading') return <Skeleton aria-label="Loading form" className="h-96 w-full max-w-3xl" />;
  if (load.status === 'error') return <TableError message={load.message ?? ASSET_MESSAGES.loadFailure} onRetry={load.retry} />;

  return (
    <div className="flex w-full max-w-3xl flex-col gap-4 pb-16">
      <RecordHeader
        title={title}
        crumbs={[{ label: 'Animal and rodent', to: ANIMAL_HOME }, { label: 'Preventive', to: '/threats/animal/preventive' }, { label: 'Schedule', to: SCHEDULE_PATH }, { label: request.id, to: requestPath(request.id) }, { label: 'Record installation' }]}
      />
      <p className="text-xs text-muted-foreground">
        Add the protection that the field team installed for {request.event.id}. The form starts at the event's place, on the nearest distribution cable span; click the span where it was installed if it differs. Saving it completes {request.id}, and the protection shows on the map.
      </p>
      <RecordForm key={request.id} request={request} />
    </div>
  );
}
