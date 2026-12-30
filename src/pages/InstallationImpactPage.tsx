import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowRight, Camera, Cylinder, GitCompareArrows, ListChecks, Plus, SearchX } from 'lucide-react';
import { AccessDenied } from '@/components/common/AccessDenied';
import { BentoCard } from '@/components/common/Bento';
import { InlineNote } from '@/components/common/InlineNote';
import { RecordHeader } from '@/components/common/RecordHeader';
import { TableEmpty } from '@/components/common/TableParts';
import { Button } from '@/components/ui/button';
import { useAppContext } from '@/contexts/AppContext';
import { rollerPath } from '@/features/assets/paths';
import { ImpactBadge, SampleBadge } from '@/features/deterrent/badges';
import { CheckDialog } from '@/features/deterrent/dialogs';
import { CHECK_DAYS_TEXT, crossingsPerHour, isBefore, type ImpactRow } from '@/features/deterrent/impact';
import { deterrentBlocked } from '@/features/deterrent/RollerInventoryPage';
import { useImpact, useRollers } from '@/features/deterrent/store';
import type { CrossingObservation } from '@/features/deterrent/types';
import { ANIMAL_HOME, EFFECTIVENESS_PATH, requestPath } from '@/features/preventive/paths';
import { usePreventive } from '@/features/preventive/store';
import { ActionButton } from '@/features/threats/ActionButton';
import { calendarDate } from '@/features/threats/calendarDate';
import { THREAT_MESSAGES } from '@/features/threats/config';
import { canThreat } from '@/features/threats/rules';
import { ROW_STATIC, TD } from '@/features/threats/tabs/table';
import { TableCard } from '@/features/threats/tabs/TableCard';
import { formatEventDate } from '@/lib/dateTime';
import { getRoleFromAccountLabel } from '@/lib/permissions';
import { cn, EMPTY_VALUE } from '@/lib/utils';

const minutesText = (minutes: number | undefined) => (!minutes ? 'time not recorded' : minutes < 60 ? `${minutes} minutes` : minutes === 60 ? '1 hour' : `${minutes / 60} hours`);

/** One side of the comparison: the photo, the crossings per hour and who counted them. */
function Side({ title, check, photo, showPhoto, tone, empty, action }: { title: string; check: CrossingObservation | null; photo: string | null; /** False when neither side has a photo, so no empty frames show. */ showPhoto: boolean; tone: string; empty: string; action?: React.ReactNode }) {
  const rate = check && crossingsPerHour(check);
  return (
    <section aria-label={title} className="flex min-w-0 flex-col overflow-hidden rounded-lg border border-border bg-background">
      <div className="flex items-center gap-2 border-b border-border px-4 py-2.5">
        <span aria-hidden="true" className={cn('size-2 rounded-full', tone)} />
        <h3 className="text-sm font-semibold text-foreground">{title}</h3>
        {check && <span className="ml-auto text-muted-foreground">{formatEventDate(check.observedAt)}</span>}
      </div>
      {showPhoto && (
      <div className="flex aspect-[16/7] items-center justify-center overflow-hidden border-b border-border bg-muted text-muted-foreground">
        {photo ? (
          <img src={photo} alt={`${title}: photo of the cable`} className="h-full w-full object-cover" />
        ) : (
          <span className="flex flex-col items-center gap-1.5">
            <Camera aria-hidden="true" className="size-5" strokeWidth={1.5} />
            No photo
          </span>
        )}
      </div>
      )}
      {check ? (
        <div className="flex flex-col gap-3 p-4">
          <p className="flex items-baseline gap-2">
            <span className="type-40 font-semibold tabular-nums tracking-tight text-foreground">{rate ?? check.animals}</span>
            <span className="text-muted-foreground">{rate === null ? 'animals crossed' : 'animals per hour'}</span>
          </p>
          <dl className="grid grid-cols-2 gap-3">
            <div>
              <dt className="text-muted-foreground">Counted</dt>
              <dd className="font-medium text-foreground">{`${check.animals} in ${minutesText(check.minutes)}`}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">New damage</dt>
              <dd className={cn('font-medium', check.damage ? 'text-destructive' : 'text-foreground')}>{check.damage ? `${check.damage} found` : 'None found'}</dd>
            </div>
          </dl>
          {check.note && <p className="border-t border-border pt-3 text-muted-foreground">{check.note}</p>}
        </div>
      ) : (
        <div className="flex flex-1 flex-col items-start justify-center gap-3 p-4">
          <p className="text-muted-foreground">{empty}</p>
          {action}
        </div>
      )}
    </section>
  );
}

const VERDICT: Record<ImpactRow['result'], string> = {
  working: 'The rollers keep most animals off this cable.',
  partly: 'Fewer animals cross, but less than half stopped. Check if the row is long enough and if there are gaps between the rollers.',
  not_working: 'Animals still cross or damage the cable. Request an inspection, or a longer row of rollers.',
  waiting: 'The check before is saved. Record a check after the installation to see the result.',
  no_before: 'Nobody counted animals before the installation, so there is nothing to compare with.',
};

/** Each check as a column, oldest first, with the installation between them. */
function ChecksChart({ checks, installedAt }: { checks: CrossingObservation[]; installedAt: string }) {
  const counted = [...checks].filter((item) => crossingsPerHour(item) !== null).reverse();
  if (counted.length < 2) return null;
  const max = Math.max(1, ...counted.map((item) => crossingsPerHour(item)!));
  const firstAfter = counted.findIndex((item) => !isBefore(item));
  return (
    <BentoCard title="Animals per hour in each check" icon={GitCompareArrows} description="A lower bar after the installation means fewer animals cross.">
      <ol className="flex h-44 items-stretch gap-4 overflow-x-auto text-xs">
        {counted.map((item, index) => {
          const value = crossingsPerHour(item)!;
          return (
            <li key={item.id} className="contents">
              {index === firstAfter && (
                <span className="flex w-24 shrink-0 flex-col items-center justify-end gap-1 text-center text-muted-foreground">
                  <span aria-hidden="true" className="w-px flex-1 border-l border-dashed border-border-strong" />
                  <span>Installed</span>
                  <span className="text-foreground">{calendarDate(installedAt)}</span>
                </span>
              )}
              <span className="flex min-w-20 flex-1 flex-col items-center justify-end gap-1">
                <span className="font-mono font-semibold tabular-nums text-foreground">{value}</span>
                <span className="flex min-h-0 w-full max-w-20 flex-1 items-end">
                  <span className={cn('block w-full rounded-t-md', isBefore(item) ? 'bg-border-strong' : 'bg-primary')} style={{ height: `${Math.max(3, (value / max) * 100)}%` }} />
                </span>
                <span className="text-muted-foreground">{isBefore(item) ? 'Before' : 'After'}</span>
                <span className="whitespace-nowrap text-foreground">{calendarDate(item.observedAt.slice(0, 10))}</span>
              </span>
            </li>
          );
        })}
      </ol>
    </BentoCard>
  );
}

function Impact({ row }: { row: ImpactRow }) {
  const { accountLabel } = useAppContext();
  const navigate = useNavigate();
  const rollers = useRollers();
  const request = usePreventive().requests.find((item) => item.id === row.roller.requestId);
  const [checking, setChecking] = useState<'before' | 'after' | null>(null);
  const [phase, setPhase] = useState<'before' | 'after'>('after');
  const blocked = deterrentBlocked(getRoleFromAccountLabel(accountLabel));
  const { roller, checks, before, after, change, result, next, sample } = row;
  const photoBefore = before?.photo ?? request?.record?.photosBefore?.[0] ?? null;
  const photoAfter = after?.photo ?? request?.record?.photosAfter?.[0] ?? null;
  const ask = (when: 'before' | 'after') => {
    setPhase(when);
    setChecking(when);
  };

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[1400px] flex-col gap-5 pb-8 animate-in fade-in duration-200">
      <RecordHeader
        title={`Before and after ${roller.code}`}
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
            <ActionButton label="Record a check" icon={Plus} disabledReason={blocked} onClick={() => ask('after')} />
          </>
        }
      />

      {sample && <InlineNote variant="info" compact>These numbers are sample data. They disappear when you record the first real check of this roller.</InlineNote>}

      <BentoCard title="Before and after" icon={GitCompareArrows} description="The last check before the rollers went on, next to the latest check after." bodyClassName="text-xs">
        <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-[minmax(0,1fr)_13rem_minmax(0,1fr)]">
          <Side
            title="Before"
            tone="bg-border-strong"
            check={before}
            photo={photoBefore}
            showPhoto={Boolean(photoBefore || photoAfter)}
            empty="No check was recorded before the installation."
            action={<ActionButton variant="outline" label="Add the check before" icon={Plus} disabledReason={blocked} onClick={() => ask('before')} />}
          />
          <div className="flex flex-col items-center justify-center gap-3 rounded-lg bg-muted p-4 text-center">
            <ArrowRight aria-hidden="true" className="size-5 rotate-90 text-muted-foreground lg:rotate-0" strokeWidth={1.5} />
            {change !== null && (
              <p className={cn('flex flex-col', change < 0 ? 'text-status-online' : 'text-destructive')}>
                <span className="type-32 font-semibold tabular-nums tracking-tight">{`${Math.abs(change)}%`}</span>
                <span className="font-medium">{change === 0 ? 'No change' : change < 0 ? 'fewer animals' : 'more animals'}</span>
              </p>
            )}
            <p className="text-muted-foreground">{VERDICT[result]}</p>
          </div>
          <Side
            title="After"
            tone="bg-primary"
            check={after}
            photo={photoAfter}
            showPhoto={Boolean(photoBefore || photoAfter)}
            empty="No check after the installation yet."
            action={<ActionButton variant="outline" label="Record a check" icon={Plus} disabledReason={blocked} onClick={() => ask('after')} />}
          />
        </div>
      </BentoCard>

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-5">
          <ChecksChart checks={checks} installedAt={roller.installedAt} />
          <TableCard
            title="All checks"
            icon={ListChecks}
            description="Newest first."
            label="All checks"
            minWidth="min-w-[760px]"
            heads={[{ label: 'Date' }, { label: 'When' }, { label: 'Animals', align: 'right' }, { label: 'Watched for' }, { label: 'Per hour', align: 'right' }, { label: 'New damage', align: 'right' }, { label: 'By' }]}
          >
            {!checks.length && (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-muted-foreground">
                  No check recorded yet.
                </td>
              </tr>
            )}
            {checks.map((item) => (
              <tr key={item.id} className={ROW_STATIC}>
                <td className={`${TD} text-foreground`}>{formatEventDate(item.observedAt)}</td>
                <td className={`${TD} text-foreground`}>{isBefore(item) ? 'Before' : 'After'}</td>
                <td className={`${TD} text-right tabular-nums text-foreground`}>{item.animals}</td>
                <td className={`${TD} text-foreground`}>{item.minutes ? minutesText(item.minutes) : EMPTY_VALUE}</td>
                <td className={`${TD} text-right font-semibold tabular-nums text-foreground`}>{crossingsPerHour(item) ?? EMPTY_VALUE}</td>
                <td className={`${TD} text-right tabular-nums text-foreground`}>{item.damage ?? EMPTY_VALUE}</td>
                <td className={`${TD} text-foreground`}>{item.by}</td>
              </tr>
            ))}
          </TableCard>
        </div>

        <BentoCard title="Next check" icon={ListChecks} description={`Checks are planned ${CHECK_DAYS_TEXT} days after the installation.`} bodyClassName="text-xs">
          <p className="text-foreground">{next ? `${next.overdue ? 'Was due' : 'Due'} on ${calendarDate(next.date)}, ${next.day} days after the installation.` : 'All planned checks are done.'}</p>
          <ul className="list-disc space-y-1.5 pl-4 text-muted-foreground">
            <li>Watch at the same time of day as the check before.</li>
            <li>Count every animal that gets past the rollers.</li>
            <li>Look for new bite marks and take one photo.</li>
          </ul>
          <div className="flex flex-col items-start gap-2 border-t border-border pt-4">
            {request && <ActionButton variant="outline" label={`Open request ${request.id}`} icon={ArrowRight} onClick={() => navigate(requestPath(request.id))} />}
            <Button variant="ghost" size="sm" className="h-8 px-3 text-xs" onClick={() => navigate(EFFECTIVENESS_PATH)}>
              Back to Effectiveness
            </Button>
          </div>
        </BentoCard>
      </div>

      <CheckDialog open={checking !== null} onOpenChange={(open) => !open && setChecking(null)} rollers={rollers} rollerKey={roller.key} startPhase={phase} />
    </div>
  );
}

/** Before and after of one installation: the two counts side by side, the trend and every check. */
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
