import { useMemo, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Camera, GitCompareArrows } from 'lucide-react';
import { AccessDenied } from '@/components/common/AccessDenied';
import { BENTO_PANEL, BENTO_SHELL, BentoCard } from '@/components/common/Bento';
import { TextField } from '@/components/common/FormFields';
import { RecordHeader } from '@/components/common/RecordHeader';
import { TableError } from '@/components/common/TableParts';
import { Skeleton } from '@/components/ui/skeleton';
import { useAppContext } from '@/contexts/AppContext';
import { useToast } from '@/contexts/ToastContext';
import { ASSET_MESSAGES, PROTECTION_CABLE_CODE } from '@/features/assets/config';
import { cableLine, closestOnLine } from '@/features/assets/geometry';
import { assetsApi, useAssetsLoad, useAssetsSnapshot, useSiteLabel } from '@/features/assets/hooks';
import { ProtectionForm } from '@/features/assets/ProtectionForm';
import type { PassiveProtection } from '@/features/assets/types';
import { CheckFields, countsOf, EMPTY_COUNTS } from '@/features/deterrent/dialogs';
import { deterrentBlocked } from '@/features/deterrent/RollerInventoryPage';
import { localMinute, validateObservation } from '@/features/deterrent/rules';
import { deterrentApi, useDeterrent } from '@/features/deterrent/store';
import { EvidencePicker } from '@/features/manualEvents/EvidencePicker';
import type { EvidenceFile } from '@/features/manualEvents/types';
import { PREVENTIVE_MESSAGES } from '@/features/preventive/config';
import { ANIMAL_HOME, REQUESTS_PATH, requestPath, SCHEDULE_PATH } from '@/features/preventive/paths';
import { canTakeAction, todayMyt } from '@/features/preventive/rules';
import { StageBadge } from '@/features/preventive/StageBadge';
import { preventiveApi, usePreventive } from '@/features/preventive/store';
import type { InstallationRequest } from '@/features/preventive/types';
import { calendarDate } from '@/features/threats/calendarDate';
import type { CameFrom } from '@/features/threats/ThreatPageBar';
import { useSites } from '@/features/sites/hooks';
import { getServerNow } from '@/lib/dateTime';
import { getRoleFromAccountLabel, type UserRole } from '@/lib/permissions';

function RecordForm({ request, role, from }: { request: InstallationRequest; role: UserRole; from: CameFrom['from'] }) {
  const navigate = useNavigate();
  const { addToast } = useToast();
  const { cables } = useAssetsSnapshot();
  const { getSite } = useSites();
  // Keeps the signed in role on the roller records, which get the first inspection on save.
  useDeterrent();
  const today = todayMyt(getServerNow());
  // A retry after a later step failed must not add the same protection again.
  const added = useRef<PassiveProtection | null>(null);
  /** Steps that are saved already: 1 the first inspection, 2 the count before. */
  const saved = useRef(0);
  const [counts, setCounts] = useState(EMPTY_COUNTS);
  const [before, setBefore] = useState<EvidenceFile | null>(null);
  const [after, setAfter] = useState<EvidenceFile | null>(null);
  const [tried, setTried] = useState(false);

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

  const [countedAt, setCountedAt] = useState(() => [`${start.installedAt}T08:00`, localMinute(getServerNow())].sort()[0]);
  /** The count is dated after the installation, so it would not be a count from before. */
  const [lateCount, setLateCount] = useState(false);
  const canCheck = !deterrentBlocked(role);
  const numbers = countsOf(counts);
  const check = {
    rollerKey: 'new',
    phase: 'before' as const,
    ...numbers,
    status: 'under_observation' as const,
    observedAt: countedAt,
    sourceEventId: '',
    note: '',
    imageName: null,
    videoName: null,
  };
  const counted = canCheck && Boolean(counts.animals.trim() || counts.damage.trim());
  const errors = counted ? validateObservation(check, localMinute(getServerNow())) : {};
  const photoErrors = [before, after].map((photo) => (photo && !photo.url ? PREVENTIVE_MESSAGES.photoInvalid : undefined));

  return (
    <ProtectionForm
      start={start}
      submitLabel="Record installation"
      changed={counted || Boolean(before || after)}
      ready={(input) => {
        const late = counted && countedAt.slice(0, 10) > input.installedAt;
        setTried(true);
        setLateCount(late);
        return !late && !Object.keys(errors).length && !photoErrors.some(Boolean);
      }}
      details={
        <>
          {canCheck && (
            <BentoCard title="Animals before the installation" icon={GitCompareArrows} description="Optional. Without this count nobody can see later if the rollers work.">
              <CheckFields value={counts} onChange={setCounts} errors={tried ? errors : { damage: errors.damage }} />
              <TextField label="Counted at" type="datetime-local" max={localMinute(getServerNow())} value={countedAt} onChange={(value) => { setCountedAt(value); setLateCount(false); }} error={lateCount ? 'Choose a time up to the installation date.' : counted ? errors.observedAt : undefined} hint="Before the rollers went on." />
            </BentoCard>
          )}
          <BentoCard title="Photos" icon={Camera} description="Optional. The same angle before and after works best.">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <EvidencePicker kind="photo" label="Before" maxEdge={1024} value={before} onChange={setBefore} error={photoErrors[0]} />
              <EvidencePicker kind="photo" label="After" maxEdge={1024} value={after} onChange={setAfter} error={photoErrors[1]} />
            </div>
          </BentoCard>
        </>
      }
      onSubmit={async (input) => {
        const roller = added.current ?? (await assetsApi.createProtection(input));
        added.current = roller;
        // Closing the request comes last, because the page leaves this form as soon as it is completed.
        if (saved.current < 1) await deterrentApi.recordInstalled(roller.id, roller.installedAt);
        saved.current = Math.max(saved.current, 1);
        if (counted && saved.current < 2) await deterrentApi.recordObservation({ ...check, rollerKey: roller.id });
        saved.current = 2;
        await preventiveApi.actOnRequest(request.id, 'record', {
          record: { rollerCode: roller.code, protectionId: roller.id, ...(before?.url ? { photosBefore: [before.url] } : {}), ...(after?.url ? { photosAfter: [after.url] } : {}) },
        });
        addToast('success', `Recorded ${roller.code}. ${request.id} is completed.`);
        navigate(requestPath(request.id), { replace: true });
      }}
      onCancel={() => navigate(from.to)}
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
  const site = useSiteLabel();
  const origin = (useLocation().state as Partial<CameFrom> | null)?.from;
  const fromSchedule = origin?.to === SCHEDULE_PATH;
  // Cancel goes back to where the form was opened: the schedule, or the request.
  const from = origin ?? { label: requestId ?? '', to: requestPath(requestId ?? '') };

  if (!request) return <Navigate to={REQUESTS_PATH} replace />;
  if (request.stage !== 'Approved') return <Navigate to={requestPath(request.id)} replace />;
  if (!canTakeAction(role, request, 'record')) return <AccessDenied pageTitle={title} message={PREVENTIVE_MESSAGES.forbidden} />;
  if (load.status === 'loading') return <Skeleton aria-label="Loading form" className="h-96 w-full" />;
  if (load.status === 'error') return <TableError message={load.message ?? ASSET_MESSAGES.loadFailure} onRetry={load.retry} />;

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[1400px] flex-col gap-5 pb-8">
      <RecordHeader
        title="Record installation"
        documentTitle={title}
        crumbs={[{ label: 'Animal and rodent', to: ANIMAL_HOME }, { label: 'Preventive', to: '/threats/animal/preventive' }, fromSchedule ? { label: 'Schedule', to: SCHEDULE_PATH } : { label: 'Installation requests', to: REQUESTS_PATH }, { label: request.id, to: requestPath(request.id) }, { label: 'Record installation' }]}
        badges={
          <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <StageBadge stage={request.stage} />
            {`Planned for ${calendarDate(request.plannedFor!)}${request.assignedTeam ? ` with ${request.assignedTeam}` : ''}. Saving completes ${request.id}.`}
          </span>
        }
      />
      <section aria-label="The request" className={BENTO_SHELL}>
        <dl className={`${BENTO_PANEL} grid grid-cols-1 gap-x-6 gap-y-3 p-4 text-xs sm:grid-cols-2 lg:grid-cols-4`}>
          {(
            [
              ['Request', request.id],
              ['Event', `${request.event.id} · ${request.event.type}`],
              ['Site', site(request.siteId)],
              ['Why', request.reason],
            ] as const
          ).map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="mb-0.5 text-muted-foreground">{label}</dt>
              <dd className="break-words font-medium text-foreground">{value}</dd>
            </div>
          ))}
        </dl>
      </section>
      <RecordForm key={request.id} request={request} role={role} from={from} />
    </div>
  );
}
