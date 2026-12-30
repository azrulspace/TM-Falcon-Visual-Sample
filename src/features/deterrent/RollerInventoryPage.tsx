import { useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, Cable, ClipboardCheck, ClipboardList, Cylinder, GitCompareArrows, ListChecks } from 'lucide-react';
import { MetricStrip } from '@/components/common/Bento';
import { ResponsiveDialogContent } from '@/components/common/ResponsiveDialogContent';
import { SearchField } from '@/components/common/SearchField';
import { SegmentedRadio } from '@/components/common/SegmentedRadio';
import { TablePagination } from '@/components/common/TableParts';
import { Button } from '@/components/ui/button';
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useSiteLabel } from '@/features/assets/hooks';
import { cablePath, rollerPath } from '@/features/assets/paths';
import { FIELD_MESSAGES } from '@/features/field/config';
import { canEditFieldSettings } from '@/features/field/settings';
import { ChecklistDialog } from '@/features/field/SettingsDialogs';
import { impactPath, REQUESTS_PATH, requestPath } from '@/features/preventive/paths';
import { ActionButton } from '@/features/threats/ActionButton';
import { calendarDate } from '@/features/threats/calendarDate';
import { THREAT_MESSAGES } from '@/features/threats/config';
import { canThreat } from '@/features/threats/rules';
import { ROW, ROW_STATIC, TD } from '@/features/threats/tabs/table';
import { ActionCell, CODE_LINK, NoMatchRow, RowMenu, TableCard, TableToolbar } from '@/features/threats/tabs/TableCard';
import { useTableView } from '@/features/threats/tabs/usePage';
import { ThreatEmptyState } from '@/features/threats/ThreatEmptyState';
import { ThreatPageBar, type CameFrom } from '@/features/threats/ThreatPageBar';
import { useUiMode } from '@/hooks/useUiMode';
import type { UserRole } from '@/lib/permissions';
import { cn } from '@/lib/utils';
import { ConditionBadge, InspectionStatusBadge } from './badges';
import { DETERRENT_MESSAGES } from './config';
import { InspectionDialog, RequestInspectionDialog } from './dialogs';
import { latestInspection, openInspection, protectedCables } from './rules';
import { deterrentApi, useDeterrent, useRollers } from './store';
import type { RollerCondition, RollerInspection, RollerRow } from './types';

/** What the list can be narrowed to. Broken and Under repair come from links of Needs action, so their chip shows only then. */
const FILTERS = ['All', 'Good', 'Needs repair', 'Inspection open', 'Broken', 'Under repair'] as const;
type Filter = (typeof FILTERS)[number];
const ALWAYS: readonly Filter[] = ['All', 'Good', 'Needs repair', 'Inspection open'];
const needsRepair = (condition: RollerCondition | undefined | null) => condition === 'Broken' || condition === 'Under repair';
const filterPath = (filter: Filter) => `?condition=${encodeURIComponent(filter)}`;
const VIEWS = [
  { value: 'rollers' as const, label: 'By roller' },
  { value: 'cables' as const, label: 'By cable' },
];
const PAGE_NAME = 'Rollers and cables';

/** Why a role cannot ask for an inspection or record a check, if it cannot. */
export const deterrentBlocked = (role: UserRole) => (!deterrentApi.available ? DETERRENT_MESSAGES.notAvailable : !canThreat(role, 'animal', 'deterrent.observe') ? DETERRENT_MESSAGES.forbidden : undefined);

/** Says that the requests live in another section, before it opens, and keeps the way back. */
function LeaveForPreventiveDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const state: CameFrom = { from: { label: PAGE_NAME, to: `${pathname}${search}` } };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <ResponsiveDialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-sm font-semibold text-foreground">Go to the Preventive tab?</DialogTitle>
          <DialogDescription className="text-xs">Installation requests are part of Preventive. You can come back here with the link at the top of that page.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} className="h-9 px-3.5 text-xs">
            Stay here
          </Button>
          <Button onClick={() => navigate(REQUESTS_PATH, { state })} className="h-9 gap-1.5 px-4 text-xs font-semibold">
            Go to Preventive
            <ArrowRight className="size-3.5" />
          </Button>
        </DialogFooter>
      </ResponsiveDialogContent>
    </Dialog>
  );
}

/** What an open inspection waits for, in plain words. */
const waitsFor = (item: RollerInspection) =>
  item.status === 'Confirmed' ? [item.plannedFor && calendarDate(item.plannedFor), item.assignedTeam].filter(Boolean).join(', ') || 'Waits for the visit' : item.status === 'Returned' ? 'Needs more detail' : 'Waits for a date';

/** One row per roller: where it is, when and why it was installed, and its condition. */
function RollersTable({ rollers, role, toggle, onAsk, onOpenInspection }: { rollers: RollerRow[]; role: UserRole; toggle: ReactNode; onAsk: (key: string) => void; onOpenInspection: (key: string) => void }) {
  const { isTablet } = useUiMode();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { inspections } = useDeterrent();
  const site = useSiteLabel();
  const filter: Filter = FILTERS.find((item) => item === params.get('condition')) ?? 'All';
  const all = rollers.map((row) => ({ ...row, latest: latestInspection(inspections, row.key), current: openInspection(inspections, row.key) }));
  const matches = (row: (typeof all)[number], item: Filter) => (item === 'All' ? true : item === 'Inspection open' ? Boolean(row.current) : item === 'Needs repair' ? needsRepair(row.latest?.condition) : row.latest?.condition === item);
  const shown = all.filter((row) => matches(row, filter));
  const { rows, footer, sort, query, search } = useTableView(shown, {
    // A link from another page can arrive with a cable or roller to look for.
    initialQuery: params.get('q') ?? '',
    fields: (row) => [row.code, row.cableCode, row.span, site(row.siteId), row.requestId],
    values: { code: (row) => row.code, span: (row) => row.span, length: (row) => row.lengthM, installed: (row) => row.installedAt, inspected: (row) => row.latest?.inspectedAt },
  });
  const choose = (item: Filter) => {
    const next = new URLSearchParams(params);
    if (item === 'All') next.delete('condition');
    else next.set('condition', item);
    setParams(next, { replace: true });
    footer.onPage(1);
  };
  const clear = () => {
    search('');
    choose('All');
  };

  return (
    <TableCard
      title="Rollers"
      icon={Cylinder}
      description="Select a roller to see its history, inspections and place on the map."
      action={toggle}
      label="Rollers"
      minWidth="min-w-[1000px]"
      toolbar={
        <TableToolbar count={`${footer.total} of ${all.length} rollers`}>
          <SearchField label="Search rollers" placeholder="Roller, cable or site" value={query} onChange={search} />
        <div role="group" aria-label="Show rollers" className="flex w-fit max-w-full items-center gap-1 overflow-x-auto rounded-lg border border-border bg-muted p-0.5 no-scrollbar">
          {FILTERS.filter((item) => ALWAYS.includes(item) || item === filter).map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={filter === item}
              onClick={() => choose(item)}
              className={cn(
                'flex items-center gap-1.5 whitespace-nowrap rounded-md font-medium transition-colors focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary',
                isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs',
                filter === item ? 'bg-segment-active font-semibold text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {item}
              <span className="rounded-md bg-card px-1.5 font-mono tabular-nums text-muted-foreground">{all.filter((row) => matches(row, item)).length}</span>
            </button>
          ))}
        </div>
        </TableToolbar>
      }
      sort={sort}
      heads={[
        { label: 'Roller', sortKey: 'code', className: 'w-[17%]' },
        { label: 'Cable', sortKey: 'span', className: 'w-[22%]' },
        { label: 'Length', align: 'right', sortKey: 'length', className: 'w-[9%]' },
        { label: 'Installed', sortKey: 'installed', first: 'desc', className: 'w-[17%]', info: 'The day the roller went on the cable, and the request that led to it. Older rollers have no request.' },
        { label: 'Condition', className: 'w-[13%]', info: 'What the last finished inspection found: Good, Broken or Under repair.' },
        { label: 'Inspection', sortKey: 'inspected', first: 'desc', info: 'The inspection that is still open and what it waits for, or else the day of the last one.' },
        { label: 'Actions', hidden: true, action: true },
      ]}
      footer={<TablePagination {...footer} range noun={['roller', 'rollers']} />}
    >
      {!rows.length && <NoMatchRow columns={7} message={query ? `No roller matches "${query}".` : filter === 'Inspection open' ? 'No roller has an open inspection.' : filter === 'Needs repair' ? 'No roller needs repair.' : `No roller is marked ${filter.toLowerCase()}.`} onClear={clear} />}
      {rows.map((row) => (
        <tr key={row.key} className={ROW} onClick={() => navigate(rollerPath(row.key))}>
          <td className={TD}>
            <span className="flex flex-col items-start">
              <Link to={rollerPath(row.key)} onClick={(event) => event.stopPropagation()} className={`${CODE_LINK} font-mono`}>
                {row.code}
              </Link>
              <span className="text-muted-foreground">{site(row.siteId)}</span>
            </span>
          </td>
          <td className={TD}>
            <span className="flex flex-col items-start">
              {row.cableId ? (
                <Link to={cablePath(row.cableId)} onClick={(event) => event.stopPropagation()} className={CODE_LINK}>
                  {row.cableCode}
                </Link>
              ) : (
                <span className="text-foreground">{row.cableCode}</span>
              )}
              {row.span !== row.cableCode && <span className="text-muted-foreground">{row.span}</span>}
            </span>
          </td>
          <td className={`${TD} text-right tabular-nums text-foreground`}>{row.lengthM} m</td>
          <td className={TD}>
            <span className="flex flex-col items-start">
              <span className="text-foreground">{calendarDate(row.installedAt)}</span>
              {row.requestId ? (
                <Link to={requestPath(row.requestId)} onClick={(event) => event.stopPropagation()} className={`${CODE_LINK} font-mono`}>
                  {row.requestId}
                </Link>
              ) : (
                <span className="text-muted-foreground">No request</span>
              )}
            </span>
          </td>
          <td className={TD}>
            <ConditionBadge condition={row.latest?.condition ?? null} />
          </td>
          <td className={TD}>
            {row.current ? (
              <span className="flex flex-col items-start gap-1">
                <InspectionStatusBadge status={row.current.status} />
                <span className="text-muted-foreground">{waitsFor(row.current)}</span>
              </span>
            ) : row.latest ? (
              <span className="flex flex-col">
                <span className="text-foreground">{calendarDate(row.latest.inspectedAt!)}</span>
                <span className="text-muted-foreground">by {row.latest.inspectedBy}</span>
              </span>
            ) : (
              <span className="text-muted-foreground">Not inspected</span>
            )}
          </td>
          <ActionCell>
            <RowMenu
              name={row.code}
              items={[
                { label: 'See roller', icon: Cylinder, to: rollerPath(row.key) },
                row.current
                  ? { label: 'Open current inspection', icon: ClipboardCheck, onClick: () => onOpenInspection(row.key) }
                  : { label: 'Request inspection', icon: ClipboardCheck, onClick: () => onAsk(row.key), disabledReason: deterrentBlocked(role) },
                { label: 'See before and after', icon: GitCompareArrows, to: impactPath(row.code) },
              ]}
            />
          </ActionCell>
        </tr>
      ))}
    </TableCard>
  );
}

/** One row per cable that carries rollers. */
function CablesTable({ rollers, toggle }: { rollers: RollerRow[]; toggle: ReactNode }) {
  const site = useSiteLabel();
  const { inspections } = useDeterrent();
  const cables = protectedCables(rollers).map((cable) => ({
    ...cable,
    needWork: rollers.filter((row) => (row.cableId ?? row.cableCode) === (cable.cableId ?? cable.cableCode) && needsRepair(latestInspection(inspections, row.key)?.condition)).length,
  }));
  const { rows, footer, sort, query, search } = useTableView(cables, {
    fields: (row) => [row.cableCode, site(row.siteId)],
    values: { cable: (row) => row.cableCode, length: (row) => row.lengthM, installed: (row) => row.lastInstalled },
  });
  return (
    <TableCard
      title="Protected cables"
      icon={Cable}
      description="Cables with at least one roller, and how much of each cable is covered."
      action={toggle}
      label="Protected cables"
      minWidth="min-w-[820px]"
      toolbar={
        <TableToolbar count={`${footer.total} of ${cables.length} cables`}>
          <SearchField label="Search protected cables" placeholder="Cable or site" value={query} onChange={search} />
        </TableToolbar>
      }
      sort={sort}
      heads={[
        { label: 'Cable', sortKey: 'cable', className: 'w-1/5' },
        { label: 'Site', className: 'w-1/4' },
        { label: 'Length covered', align: 'right', sortKey: 'length', className: 'w-[15%]' },
        { label: 'Last installed', sortKey: 'installed', first: 'desc', className: 'w-1/5' },
        { label: 'Roller condition' },
        { label: 'Actions', hidden: true, action: true },
      ]}
      footer={<TablePagination {...footer} range noun={['cable', 'cables']} />}
    >
      {!rows.length && <NoMatchRow columns={6} message={`No protected cable matches "${query}".`} onClear={() => search('')} />}
      {rows.map((row) => (
        <tr key={row.cableId ?? row.cableCode} className={ROW_STATIC}>
          <td className={TD}>
            {row.cableId ? (
              <Link to={cablePath(row.cableId)} className={CODE_LINK}>
                {row.cableCode}
              </Link>
            ) : (
              row.cableCode
            )}
          </td>
          <td className={`${TD} text-foreground`}>{site(row.siteId)}</td>
          <td className={`${TD} text-right tabular-nums text-foreground`}>{row.lengthM} m</td>
          <td className={`${TD} text-foreground`}>{calendarDate(row.lastInstalled)}</td>
          <td className={TD}>{row.needWork ? <span className="text-status-warning">{`${row.needWork} ${row.needWork === 1 ? 'roller needs' : 'rollers need'} repair`}</span> : <span className="text-foreground">All rollers are good</span>}</td>
          <ActionCell>
            <RowMenu
              name={row.cableCode}
              items={[
                { label: 'See rollers', icon: Cylinder, to: `?q=${encodeURIComponent(row.cableCode)}` },
                ...(row.cableId ? [{ label: 'Open cable', icon: Cable, to: cablePath(row.cableId) }] : []),
              ]}
            />
          </ActionCell>
        </tr>
      ))}
    </TableCard>
  );
}

/**
 * Rollers and cables: the one list of what is installed. It joins the earlier pages Protected cables,
 * Installation records and Roller inventory, which listed the same rollers three times.
 */
export function RollerInventoryPage({ role, description }: { role: UserRole; description: string }) {
  const [params, setParams] = useSearchParams();
  const rollers = useRollers();
  const { inspections } = useDeterrent();
  const [asking, setAsking] = useState(false);
  const [editingChecklist, setEditingChecklist] = useState(false);
  const [leaving, setLeaving] = useState(false);
  /** The roller whose open inspection is shown. */
  const [inspecting, setInspecting] = useState<string | null>(null);
  /** The roller of the row that asked, or null from the page button. */
  const [askFor, setAskFor] = useState<string | null>(null);
  const ask = (key: string | null) => {
    setAskFor(key);
    setAsking(true);
  };
  const view = params.get('view') === 'cables' ? 'cables' : 'rollers';
  const toggle = <SegmentedRadio label="List by" options={VIEWS} value={view} onChange={(next) => setParams(next === 'cables' ? { view: 'cables' } : {}, { replace: true })} className="w-fit" />;
  const requests = <ActionButton variant="outline" label="Installation requests" icon={ClipboardList} onClick={() => setLeaving(true)} />;
  const leaveDialog = <LeaveForPreventiveDialog open={leaving} onOpenChange={setLeaving} />;

  if (!rollers.length)
    return (
      <div className="flex flex-col gap-4">
        <ThreatPageBar description={description} actions={requests} />
        <ThreatEmptyState title="No rollers installed yet" message={THREAT_MESSAGES.noRollers} />
        {leaveDialog}
      </div>
    );

  const conditionOf = (row: RollerRow) => latestInspection(inspections, row.key)?.condition;
  const count = (condition: RollerCondition | undefined) => rollers.filter((row) => conditionOf(row) === condition).length;
  const broken = count('Broken');
  const repairing = count('Under repair');
  const uninspected = count(undefined);
  const waiting = rollers.filter((row) => openInspection(inspections, row.key)).length;
  const cables = protectedCables(rollers).length;
  const inspected = rollers.find((row) => row.key === inspecting) ?? null;

  return (
    <div className="flex flex-col gap-4">
      <ThreatPageBar
        description={description}
        actions={
          <>
            <ActionButton variant="outline" label="Edit checklist" icon={ListChecks} disabledReason={canEditFieldSettings(role) ? undefined : FIELD_MESSAGES.settingsForbidden} onClick={() => setEditingChecklist(true)} />
            {requests}
            <ActionButton label="Request inspection" icon={ClipboardCheck} disabledReason={deterrentBlocked(role)} onClick={() => ask(null)} />
          </>
        }
      />

      <MetricStrip
        title="Are the rollers in good condition?"
        description="From the last finished inspection of each roller. Select a number to see those rollers."
        icon={Cylinder}
        items={[
          { key: 'rollers', label: 'Rollers installed', value: String(rollers.length), caption: `On ${cables} ${cables === 1 ? 'cable' : 'cables'}, ${rollers.reduce((sum, row) => sum + row.lengthM, 0).toLocaleString('en-US')} m covered`, to: '?' },
          { key: 'good', label: 'In good condition', value: String(count('Good')), caption: uninspected ? `${uninspected} not inspected yet` : 'Nothing to do', to: filterPath('Good') },
          { key: 'repair', label: 'Need repair', value: String(broken + repairing), caption: `${broken} broken, ${repairing} under repair`, tone: broken + repairing ? 'warning' : 'default', to: filterPath('Needs repair') },
          { key: 'waiting', label: 'Inspections open', value: String(waiting), caption: 'Requested, not finished yet', to: filterPath('Inspection open') },
        ]}
      />

      {view === 'cables' ? (
        <CablesTable rollers={rollers} toggle={toggle} />
      ) : (
        <RollersTable key={params.get('q') ?? ''} rollers={rollers} role={role} toggle={toggle} onAsk={ask} onOpenInspection={setInspecting} />
      )}

      {leaveDialog}
      <ChecklistDialog open={editingChecklist} onOpenChange={setEditingChecklist} />
      <RequestInspectionDialog open={asking} onOpenChange={setAsking} rollers={rollers} rollerKey={askFor} />
      {inspected && (
        <InspectionDialog
          inspection={openInspection(inspections, inspected.key)}
          onClose={() => setInspecting(null)}
          roller={inspected}
          canReview={canThreat(role, 'animal', 'deterrent.schedule')}
          canInspect={canThreat(role, 'animal', 'deterrent.observe')}
        />
      )}
    </div>
  );
}
