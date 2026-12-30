import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowRight, Camera, ChartColumn, Cylinder, ListChecks, Plus, SearchX, ShieldCheck } from 'lucide-react';
import { AccessDenied } from '@/components/common/AccessDenied';
import { BentoCard, MetricStrip } from '@/components/common/Bento';
import { InlineNote } from '@/components/common/InlineNote';
import { RecordHeader } from '@/components/common/RecordHeader';
import { TableEmpty } from '@/components/common/TableParts';
import { Button } from '@/components/ui/button';
import { useAppContext } from '@/contexts/AppContext';
import { useAssets as useDeviceContext } from '@/contexts/AssetsContext';
import { useEvents } from '@/contexts/EventsContext';
import { rollerPath } from '@/features/assets/paths';
import { ImpactBadge, SampleBadge } from '@/features/deterrent/badges';
import { ObservationDialog } from '@/features/deterrent/dialogs';
import { dayOfObservation, IMPACT_CFG, nearestCamera, OBSERVE_DAYS_TEXT, type ImpactRow } from '@/features/deterrent/impact';
import { ObservationTable } from '@/features/deterrent/ObservationTable';
import { deterrentBlocked } from '@/features/deterrent/RollerInventoryPage';
import { useImpact, useRollers } from '@/features/deterrent/store';
import type { CrossingObservation } from '@/features/deterrent/types';
import { ANIMAL_HOME, EFFECTIVENESS_PATH, requestPath } from '@/features/preventive/paths';
import { usePreventive } from '@/features/preventive/store';
import { ActionButton } from '@/features/threats/ActionButton';
import { calendarDate } from '@/features/threats/calendarDate';
import { CameraCard } from '@/features/threats/CameraCard';
import { cameraEventsSince, latestByCamera, placeOfCamera } from '@/features/threats/cameras';
import { THREAT_MESSAGES } from '@/features/threats/config';
import { canThreat, threatOfDevice } from '@/features/threats/rules';
import { eventsOfThreat } from '@/features/threats/analytics';
import { getRoleFromAccountLabel } from '@/lib/permissions';
import { cn } from '@/lib/utils';

const VERDICT: Record<ImpactRow['result'], string> = {
  working: 'The roller keeps most animals off this cable.',
  partly: 'Some animals turn back, but many still get across. Check if the row is long enough and if there are gaps between the rollers.',
  not_working: 'Most animals still get across, or new damage was found. Request an inspection, or a longer row of rollers.',
  waiting: 'No animals were counted here since the installation. Record an observation to see the result.',
};

const people = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Each visit as one column: the animals that turned back stand on the ones that got across. Oldest first. */
function VisitsChart({ records }: { records: CrossingObservation[] }) {
  const visits = [...records].filter((item) => item.turnedBack !== undefined).reverse();
  const max = Math.max(1, ...visits.map((item) => item.animals + item.turnedBack!));
  const legend = [
    { label: 'Turned back', tone: 'bg-primary' },
    { label: 'Got across', tone: 'bg-status-warning' },
  ];
  return (
    <BentoCard title="Animals at each visit" icon={ChartColumn} description="A good roller has a tall Turned back part and little or no Got across." bodyClassName="gap-4 text-xs">
      {visits.length ? (
        <>
          <ul className="flex flex-wrap gap-4 text-muted-foreground">
            {legend.map((item) => (
              <li key={item.label} className="flex items-center gap-1.5">
                <span aria-hidden="true" className={cn('size-2.5 rounded-sm', item.tone)} />
                {item.label}
              </li>
            ))}
          </ul>
          <ol className="flex h-52 items-stretch justify-around gap-4 overflow-x-auto">
            {visits.map((item) => (
              <li key={item.id} className="flex min-w-20 flex-1 flex-col items-center gap-1.5">
                <span className="flex min-h-0 w-full max-w-16 flex-1 flex-col justify-end gap-0.5">
                  {[
                    { value: item.turnedBack!, tone: 'bg-primary text-primary-foreground', name: 'turned back' },
                    { value: item.animals, tone: 'bg-status-warning text-background', name: 'got across' },
                  ].map(
                    (part) =>
                      part.value > 0 && (
                        <span key={part.name} className={cn('flex min-h-5 items-center justify-center rounded-sm font-mono font-semibold tabular-nums', part.tone)} style={{ height: `${(part.value / max) * 100}%` }}>
                          {part.value}
                          <span className="sr-only"> {part.name}</span>
                        </span>
                      ),
                  )}
                </span>
                <span className="whitespace-nowrap text-foreground">{calendarDate(dayOfObservation(item.observedAt))}</span>
              </li>
            ))}
          </ol>
        </>
      ) : (
        <p className="py-8 text-center text-muted-foreground">No visit with both counts yet.</p>
      )}
    </BentoCard>
  );
}

/** The camera that stands nearest to the roller, with live view and what it saw since the installation. */
function NearCamera({ row }: { row: ImpactRow }) {
  const { richDevices } = useDeviceContext();
  const { events } = useEvents();
  const { roller } = row;
  const own = useMemo(() => eventsOfThreat(events, 'animal'), [events]);
  const near = useMemo(() => {
    const cameras = richDevices.flatMap((device) => {
      const place = device.type === 'Camera' && (device.threatId ?? threatOfDevice(device.identifier)) === 'animal' ? placeOfCamera(device) : null;
      return place ? [{ device, ...place }] : [];
    });
    return nearestCamera(roller, cameras);
  }, [richDevices, roller]);
  if (!near)
    return (
      <BentoCard title="Nearest camera" icon={Camera} bodyClassName="text-xs">
        <p className="text-muted-foreground">No camera stands within {IMPACT_CFG.cameraMetres} m of this roller.</p>
      </BentoCard>
    );
  const { device } = near.camera;
  const seen = cameraEventsSince(own, device.identifier, Date.parse(`${roller.installedAt}T00:00:00+08:00`)).length;
  return (
    <CameraCard camera={device} latest={latestByCamera(own).get(device.identifier)} threatId="animal" subtitle={`Nearest camera, ${near.metres} m from ${roller.code}`} countText={`${people(seen, 'event')} since installation`}>
      <p className="text-xs text-muted-foreground">
        {seen ? `${people(seen, 'animal event')} from this camera since the roller went on, ${calendarDate(roller.installedAt)}.` : `No animal event from this camera since the roller went on, ${calendarDate(roller.installedAt)}.`} Camera events do not change the result, because a camera does not count who turned back.
      </p>
    </CameraCard>
  );
}

function Impact({ row }: { row: ImpactRow }) {
  const { accountLabel } = useAppContext();
  const navigate = useNavigate();
  const rollers = useRollers();
  const request = usePreventive().requests.find((item) => item.id === row.roller.requestId);
  const [recording, setRecording] = useState(false);
  const blocked = deterrentBlocked(getRoleFromAccountLabel(accountLabel));
  const { roller, records, summary, result, next, sample } = row;
  const record = (variant?: 'outline') => <ActionButton variant={variant} label="Record an observation" icon={Plus} disabledReason={blocked} onClick={() => setRecording(true)} />;

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[1920px] flex-col gap-5 pb-8 animate-in fade-in duration-200">
      <RecordHeader
        title={`Effectiveness of ${roller.code}`}
        crumbs={[{ label: 'Animal and rodent', to: ANIMAL_HOME }, { label: 'Deterrent', to: '/threats/animal/deterrent' }, { label: 'Effectiveness', to: EFFECTIVENESS_PATH }, { label: roller.code }]}
        badges={
          <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <ImpactBadge result={result} />
            {sample && <SampleBadge />}
            Installed {calendarDate(roller.installedAt)} on cable {roller.cableCode}
          </span>
        }
        actions={
          <>
            <ActionButton variant="outline" label="See roller" icon={Cylinder} onClick={() => navigate(rollerPath(roller.key))} />
            {record()}
          </>
        }
      />

      {sample && <InlineNote variant="info" compact>These observations are sample data. They disappear when you record the first real observation of this roller.</InlineNote>}

      <MetricStrip
        title="Does this roller work?"
        description={VERDICT[result]}
        icon={ShieldCheck}
        info={
          <>
            <p>{`The average of every observation since the installation. Working means that at least ${IMPACT_CFG.workingShare}% of the animals turned back, and Partly working at least ${IMPACT_CFG.partlyShare}%.`}</p>
            <p>New damage at the latest visit always means Not working.</p>
          </>
        }
        items={[
          { key: 'share', label: 'Animals that turned back', value: summary.share === null ? 'Not yet' : `${summary.share}%`, caption: summary.share === null ? 'No animals counted yet' : `${summary.turnedBack} of ${people(summary.turnedBack + summary.crossed, 'animal')}, all visits together`, tone: result === 'working' ? 'online' : result === 'partly' ? 'warning' : result === 'not_working' ? 'critical' : 'default' },
          { key: 'hour', label: 'Got across per hour', value: summary.perHour === null ? 'Not yet' : String(summary.perHour), caption: summary.perHour === null ? 'No watching time recorded' : `Average over ${people(summary.hours, 'hour')} of watching` },
          { key: 'visits', label: 'Observations', value: String(summary.observations), caption: summary.lastAt ? `Latest on ${calendarDate(dayOfObservation(summary.lastAt))}` : 'None recorded yet' },
          { key: 'damage', label: 'New damage found', value: String(summary.damage), caption: 'Bite marks or cuts, all visits', tone: summary.damage ? 'critical' : 'default' },
        ]}
      />

      <div className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-2 xl:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-5 *:last:flex-1 xl:col-span-8">
          <VisitsChart records={records} />
          <BentoCard title="Next observation" icon={ListChecks} description={`Planned ${OBSERVE_DAYS_TEXT} days after the installation.`} bodyClassName="gap-3 text-xs">
            <p className={cn('text-sm font-semibold', next?.overdue ? 'text-destructive' : 'text-foreground')}>{next ? `${next.overdue ? 'Was due' : 'Due'} on ${calendarDate(next.date)}, ${next.day} days after the installation` : 'All planned observations are done'}</p>
            <ul className="list-disc space-y-1.5 pl-4 text-muted-foreground">
              <li>Watch at a time when animals are active here.</li>
              <li>Count the animals that turn back and the ones that get across.</li>
              <li>Look for new bite marks and take one photo.</li>
            </ul>
            {request && (
              <div className="flex">
                <ActionButton variant="outline" label={`Open request ${request.id}`} icon={ArrowRight} onClick={() => navigate(requestPath(request.id))} />
              </div>
            )}
          </BentoCard>
        </div>
        <div className="flex min-w-0 flex-col *:flex-1 xl:col-span-4">
          <NearCamera row={row} />
        </div>
      </div>

      <ObservationTable title="Observation records" description="Every visit behind this result, newest first. Select one to see all details." observations={records} rollers={rollers} showRoller={false} emptyAction={record('outline')} />

      <ObservationDialog open={recording} onOpenChange={setRecording} rollers={rollers} rollerKey={roller.key} />
    </div>
  );
}

/** Effectiveness of one roller: the average of its observations, each visit, the nearest camera and every record. */
export default function InstallationImpactPage() {
  const { rollerCode } = useParams();
  const { accountLabel } = useAppContext();
  const navigate = useNavigate();
  const row = useImpact().find((item) => item.roller.code === rollerCode);
  if (!canThreat(getRoleFromAccountLabel(accountLabel), 'animal', 'deterrent.view')) return <AccessDenied pageTitle="Effectiveness" message={THREAT_MESSAGES.noAccess} />;
  if (!row)
    return (
      <TableEmpty
        icon={<SearchX className="size-5" />}
        title="This roller does not exist or was deleted."
        action={
          <Button variant="outline" size="sm" className="h-8 px-3 text-xs" onClick={() => navigate(EFFECTIVENESS_PATH)}>
            Back to Effectiveness
          </Button>
        }
      />
    );
  return <Impact key={row.roller.key} row={row} />;
}
