import { useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ClipboardCheck, Cylinder, Eye, HelpCircle, SearchX } from 'lucide-react';
import { AccessDenied } from '@/components/common/AccessDenied';
import { RecordHeader } from '@/components/common/RecordHeader';
import { TableEmpty, TableError, TablePagination } from '@/components/common/TableParts';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAppContext } from '@/contexts/AppContext';
import { ASSET_MESSAGES } from '@/features/assets/config';
import { useAssetsLoad, useCategories, useProtection, useSiteLabel } from '@/features/assets/hooks';
import { segmentClass } from '@/features/assets/ListControls';
import { DetailCard, NotSet } from '@/features/assets/RecordPage';
import { formatLength } from '@/features/assets/rules';
import type { PassiveProtection } from '@/features/assets/types';
import { ConditionBadge, ImpactBadge, InspectionStatusBadge } from '@/features/deterrent/badges';
import { InspectionDialog, ObservationDialog, RequestInspectionDialog } from '@/features/deterrent/dialogs';
import { ObservationTable } from '@/features/deterrent/ObservationTable';
import { PlaceCard } from '@/features/deterrent/PlaceCard';
import { deterrentBlocked } from '@/features/deterrent/RollerInventoryPage';
import { inspectionsOf, latestInspection, openInspection } from '@/features/deterrent/rules';
import { useDeterrent, useImpact, useRollers } from '@/features/deterrent/store';
import { EventReference, PersonLine } from '@/features/preventive/EventReference';
import { ANIMAL_HOME, impactPath, INVENTORY_PATH, requestPath } from '@/features/preventive/paths';
import { usePreventive } from '@/features/preventive/store';
import { useFieldInspections } from '@/features/field/hooks';
import { checklistSummary, fieldChecklistOf, type FieldInspection } from '@/features/field/inspections';
import { ActionButton } from '@/features/threats/ActionButton';
import { calendarDate } from '@/features/threats/calendarDate';
import { THREAT_MESSAGES } from '@/features/threats/config';
import { canThreat } from '@/features/threats/rules';
import { ROW_STATIC, TD } from '@/features/threats/tabs/table';
import { CODE_LINK, TableCard } from '@/features/threats/tabs/TableCard';
import { usePage } from '@/features/threats/tabs/usePage';
import { useUiMode } from '@/hooks/useUiMode';
import { formatEventDate } from '@/lib/dateTime';
import { getRoleFromAccountLabel } from '@/lib/permissions';
import { cn, EMPTY_VALUE } from '@/lib/utils';

/** Why the protection stands here: the event and request behind it, or who added it. */
function WhyCard({ record }: { record: PassiveProtection }) {
  const request = usePreventive().requests.find((item) => item.record?.protectionId === record.id);
  if (!request?.record)
    return (
      <DetailCard
        bento
        icon={HelpCircle}
        title="Why it was installed"
        items={[]}
        lead={<p className="text-foreground">{`${record.addedBy ?? 'Admin'} added it on ${formatEventDate(record.addedAt ?? record.updatedAt)}. Installation requests did not exist yet, so there is no event behind it.`}</p>}
      />
    );
  const { approvedBy, plannedFor } = request;
  return (
    <DetailCard
      bento
      icon={HelpCircle}
      title="Why it was installed"
      columns={2}
      lead={
        <>
          <p>
            Installed after request{' '}
            <Link to={requestPath(request.id)} className={`${CODE_LINK} font-mono`}>
              {request.id}
            </Link>
            , which was made because of this event.
          </p>
          <EventReference event={request.event} />
        </>
      }
      items={[
        { label: 'Reason for the request', value: request.reason, wide: true },
        { label: 'Requested by', value: <PersonLine name={request.requestedBy} detail={formatEventDate(request.requestedAt)} /> },
        { label: 'Approved by', value: <PersonLine name={approvedBy!} detail={`Planned ${calendarDate(plannedFor!)}`} /> },
        { label: 'Installation recorded by', value: <PersonLine name={request.record.recordedBy} detail={formatEventDate(request.record.recordedAt)} /> },
      ]}
    />
  );
}

function RollerRecord({ record }: { record: PassiveProtection }) {
  const { accountLabel } = useAppContext();
  const role = getRoleFromAccountLabel(accountLabel);
  const { isTablet } = useUiMode();
  const site = useSiteLabel();
  const { getCategory } = useCategories();
  const rollers = useRollers();
  const doc = useDeterrent();
  const fieldInspections = useFieldInspections();
  const [params, setParams] = useSearchParams();
  const [dialog, setDialog] = useState<'inspection' | 'observation' | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const roller = rollers.find((row) => row.key === record.id);
  const inspections = inspectionsOf(doc.inspections, record.id);
  const observations = doc.observations.filter((item) => item.rollerKey === record.id);
  const { rows, footer } = usePage(inspections);
  const condition = <ConditionBadge condition={latestInspection(doc.inspections, record.id)?.condition ?? null} />;
  const impact = useImpact().find((row) => row.roller.key === record.id);
  const observed = impact && (
    <Link to={impactPath(record.code)} className="inline-flex items-center gap-2 rounded text-xs text-link hover:text-link-hover hover:underline focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary">
      <ImpactBadge result={impact.result} />
      {impact.sample ? 'See effectiveness (sample)' : 'See effectiveness'}
    </Link>
  );
  const waiting = openInspection(doc.inspections, record.id);
  const blocked = record.deleted ? 'This roller is deleted.' : deterrentBlocked(role);
  const tab = params.get('tab') === 'observations' ? 'observations' : 'inspections';
  const type = getCategory(record.typeCode)?.name ?? record.typeCode;
  const facts: Array<{ label: string; value: ReactNode; wide?: boolean }> = [
    { label: 'Type', value: type },
    { label: 'Site', value: site(record.siteId) },
    { label: 'Cable span', value: <span className="font-mono">FDCBL · {record.spanLabel}</span> },
    { label: 'Length', value: formatLength(record.lengthM) },
    { label: 'Installation date', value: calendarDate(record.installedAt) },
    { label: 'Condition', value: condition },
    { label: 'Does it work?', value: observed, wide: true },
    { label: 'Note', value: record.note || <NotSet />, wide: true },
    { label: 'Added', value: formatEventDate(record.addedAt ?? record.updatedAt) },
    { label: 'Last updated', value: formatEventDate(record.updatedAt) },
  ];

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[1920px] flex-col gap-5 pb-8 animate-in fade-in duration-200">
      <RecordHeader
        title={record.code}
        crumbs={[{ label: 'Animal and rodent', to: ANIMAL_HOME }, { label: 'Deterrent', to: '/threats/animal/deterrent' }, { label: 'Rollers and cables', to: INVENTORY_PATH }, { label: record.code }]}
        badges={
          <span className="flex flex-wrap items-center gap-2 text-sm">
            {condition}
            {observed}
          </span>
        }
        actions={
          <>
            {waiting ? (
              <ActionButton variant="outline" label="Open current inspection" icon={ClipboardCheck} onClick={() => setOpenId(waiting.id)} />
            ) : (
              <ActionButton variant="outline" label="Request inspection" icon={ClipboardCheck} disabledReason={blocked} onClick={() => setDialog('inspection')} />
            )}
            <ActionButton variant="outline" label="Record an observation" icon={Eye} disabledReason={blocked} onClick={() => setDialog('observation')} />
          </>
        }
      />

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <DetailCard bento icon={Cylinder} title="Roller details" columns={2} items={facts} />
        <WhyCard record={record} />
      </div>

      <PlaceCard
        title="Where it is"
        place={record}
        subject="this roller"
        markerName={`This roller (${record.code})`}
        ownKey={record.id}
        note={`The position on the cable is approximate, so confirm it on site. The lines are the distribution cables of ${site(record.siteId)}.`}
      />

      <Tabs
        value={tab}
        onValueChange={(next) => {
          const updated = new URLSearchParams(params);
          if (next === 'observations') updated.set('tab', next);
          else updated.delete('tab');
          setParams(updated, { replace: true });
        }}
        className="gap-4"
      >
        <TabsList aria-label="Records" className={cn(isTablet && 'h-11')}>
          <TabsTrigger value="inspections" className={cn(segmentClass, isTablet && 'px-4 text-sm')}>
            Inspections ({inspections.length})
          </TabsTrigger>
          <TabsTrigger value="observations" className={cn(segmentClass, isTablet && 'px-4 text-sm')}>
            Observations ({observations.length})
          </TabsTrigger>
        </TabsList>
        <TabsContent value="inspections">
          <TableCard
            label="Inspections"
            minWidth="min-w-[1120px]"
            heads={[{ label: 'Inspection' }, { label: 'Status' }, { label: 'Reason' }, { label: 'Requested' }, { label: 'Inspection date' }, { label: 'Condition' }, { label: 'Findings' }, { label: 'Field checklist' }]}
            footer={<TablePagination {...footer} summary={`${inspections.length} ${inspections.length === 1 ? 'record' : 'records'}`} noun={['record', 'records']} />}
          >
            {!rows.length && (
              <tr>
                <td colSpan={8} className="px-4 py-12 text-center text-muted-foreground">
                  No inspections recorded yet.
                </td>
              </tr>
            )}
            {rows.map((item) => (
              <tr key={item.id} className={ROW_STATIC}>
                <td className={TD}>
                  <button type="button" onClick={() => setOpenId(item.id)} className={`${CODE_LINK} font-mono`}>
                    {item.id}
                  </button>
                </td>
                <td className={TD}>
                  <InspectionStatusBadge status={item.status} />
                </td>
                <td className="max-w-72 px-4 py-2 text-foreground">{item.reason}</td>
                <td className={`${TD} text-foreground`}>
                  <PersonLine name={item.requestedBy} detail={formatEventDate(item.requestedAt)} />
                </td>
                <td className={`${TD} text-foreground`}>{item.inspectedAt ? `Inspected ${calendarDate(item.inspectedAt)}` : <span className="text-muted-foreground">{EMPTY_VALUE}</span>}</td>
                <td className={TD}>{item.condition ? <ConditionBadge condition={item.condition} /> : <span className="text-muted-foreground">{EMPTY_VALUE}</span>}</td>
                <td className="max-w-72 px-4 py-2 text-foreground">{item.findings || <span className="text-muted-foreground">{EMPTY_VALUE}</span>}</td>
                <td className="px-4 py-2 align-top">
                  <FieldChecklistCell checklist={fieldChecklistOf(fieldInspections.records, item.id)} />
                </td>
              </tr>
            ))}
          </TableCard>
        </TabsContent>
        <TabsContent value="observations">
          <ObservationTable observations={observations} rollers={rollers} showRoller={false} />
        </TabsContent>
      </Tabs>

      {roller && (
        <>
          <RequestInspectionDialog open={dialog === 'inspection'} onOpenChange={(open) => !open && setDialog(null)} rollers={rollers} rollerKey={record.id} />
          <ObservationDialog open={dialog === 'observation'} onOpenChange={(open) => !open && setDialog(null)} rollers={rollers} rollerKey={record.id} />
          <InspectionDialog
            inspection={inspections.find((item) => item.id === openId) ?? null}
            onClose={() => setOpenId(null)}
            roller={roller}
            canReview={canThreat(role, 'animal', 'preventive.approve')}
            canInspect={canThreat(role, 'animal', 'deterrent.observe')}
          />
        </>
      )}
    </div>
  );
}

/** The checklist a field team filled for an inspection: Pass and Issue per item, and the events the issues made. */
function FieldChecklistCell({ checklist }: { checklist: FieldInspection | null }) {
  if (!checklist) return <span className="text-muted-foreground">{EMPTY_VALUE}</span>;
  return (
    <details className="text-xs">
      <summary className="cursor-pointer font-medium text-foreground">{checklistSummary(checklist)}</summary>
      <ul className="mt-1.5 space-y-1">
        {checklist.items.map((entry) => (
          <li key={entry.label} className="flex items-center gap-1.5">
            <span className={cn('inline-flex h-5 items-center rounded-[6px] border px-1.5 font-medium', entry.result === 'pass' ? 'border-status-online-border bg-status-online-tint text-status-online' : 'border-status-warning-border bg-status-warning-tint text-status-warning')}>
              {entry.result === 'pass' ? 'Pass' : 'Issue'}
            </span>
            <span className="text-foreground">{entry.label}</span>
          </li>
        ))}
      </ul>
      <p className="mt-1.5 text-muted-foreground">
        {checklist.by}, {formatEventDate(checklist.at)}
        {checklist.createdEventIds.length > 0 && (
          <>
            {'. Events: '}
            {checklist.createdEventIds.map((eventId, index) => (
              <span key={eventId}>
                {index > 0 && ', '}
                <Link to={`/events/${eventId}`} className={`${CODE_LINK} font-mono`}>
                  {eventId}
                </Link>
              </span>
            ))}
          </>
        )}
      </p>
    </details>
  );
}

/** Passive protection detail: what it is, why it is here, its place, inspections and observations. */
export default function RollerRecordPage() {
  const { id } = useParams();
  const record = useProtection(id);
  const load = useAssetsLoad();
  const navigate = useNavigate();
  const { accountLabel } = useAppContext();
  if (!canThreat(getRoleFromAccountLabel(accountLabel), 'animal', 'deterrent.view')) return <AccessDenied pageTitle="Roller" message={THREAT_MESSAGES.noAccess} />;
  if (load.status === 'loading') return <Skeleton aria-label="Loading roller" className="h-96 w-full" />;
  if (load.status === 'error') return <TableError message={load.message ?? ASSET_MESSAGES.loadFailure} onRetry={load.retry} />;
  if (!record)
    return (
      <TableEmpty
        icon={<SearchX className="size-5" />}
        title={ASSET_MESSAGES.protectionNotFound}
        action={
          <Button variant="outline" size="sm" className="h-8 px-3 text-xs" onClick={() => navigate(INVENTORY_PATH)}>
            Back to Rollers and cables
          </Button>
        }
      />
    );
  return <RollerRecord key={record.id} record={record} />;
}
