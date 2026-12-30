import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Cable, Cylinder, GitCompareArrows, ListChecks, Plus, ShieldCheck } from 'lucide-react';
import { BentoCard, Details, MetricStrip } from '@/components/common/Bento';
import { CardSelect } from '@/components/common/CardSelect';
import { SearchField } from '@/components/common/SearchField';
import { TablePagination } from '@/components/common/TableParts';
import { cablePath, rollerPath } from '@/features/assets/paths';
import { impactPath } from '@/features/preventive/paths';
import { ActionButton } from '@/features/threats/ActionButton';
import { calendarDate } from '@/features/threats/calendarDate';
import { THREAT_MESSAGES } from '@/features/threats/config';
import { ROW, ROW_STATIC, TD } from '@/features/threats/tabs/table';
import { ActionCell, CODE_LINK, NoMatchRow, RowMenu, TableCard, TableToolbar } from '@/features/threats/tabs/TableCard';
import { useTableView } from '@/features/threats/tabs/usePage';
import { ThreatEmptyState } from '@/features/threats/ThreatEmptyState';
import { ThreatPageBar } from '@/features/threats/ThreatPageBar';
import type { UserRole } from '@/lib/permissions';
import { cn, EMPTY_VALUE } from '@/lib/utils';
import { ImpactBadge, SampleBadge } from './badges';
import { CheckDialog } from './dialogs';
import { CHECK_DAYS_TEXT, crossingsPerHour, IMPACT_CFG, impactSummary, RESULT_LABELS, type ImpactResult } from './impact';
import { changeText, ImpactBars } from './ImpactBars';
import { deterrentBlocked } from './RollerInventoryPage';
import { successBySpan } from './rules';
import { useDeterrent, useImpact, useRollers } from './store';

const STEPS = [
  ['Check before', 'A person watches the cable and counts the animals that cross it.'],
  ['Install the rollers', 'The field team puts the rollers on the cable.'],
  ['Check after', `The same count is done ${CHECK_DAYS_TEXT} days later. At least ${IMPACT_CFG.workingDrop}% fewer animals means the rollers work.`],
] as const;

type ResultFilter = ImpactResult | 'all' | 'compared' | 'attention' | 'overdue';
const RESULTS: ReadonlyArray<{ value: ResultFilter; label: string }> = [
  { value: 'all', label: 'Every result' },
  { value: 'compared', label: 'Checked before and after' },
  { value: 'attention', label: 'Needs attention' },
  { value: 'overdue', label: 'Check overdue' },
  ...(Object.keys(RESULT_LABELS) as ImpactResult[]).map((value) => ({ value, label: RESULT_LABELS[value] })),
];
/** The same rules as `impactSummary`, so a figure and the rows it opens agree. */
const matches = (row: ReturnType<typeof useImpact>[number], filter: ResultFilter) => {
  const attention = row.result === 'partly' || row.result === 'not_working';
  if (filter === 'all') return true;
  if (filter === 'compared') return attention || row.result === 'working';
  if (filter === 'attention') return attention;
  if (filter === 'overdue') return Boolean(row.next?.overdue);
  return row.result === filter;
};

/** Effectiveness: each installation with the crossings counted before and after it. */
export function EffectivenessPage({ role, description }: { role: UserRole; description: string }) {
  const navigate = useNavigate();
  const rollers = useRollers();
  const { observations } = useDeterrent();
  const all = useImpact();
  const [params, setParams] = useSearchParams();
  const result = RESULTS.find((item) => item.value === params.get('result'))?.value ?? 'all';
  const setResult = (next: ResultFilter) => setParams(next === 'all' ? {} : { result: next }, { replace: true });
  /** The roller to check, null for the page button, undefined while the dialog is closed. */
  const [checking, setChecking] = useState<string | null | undefined>(undefined);
  const blocked = deterrentBlocked(role) ?? (rollers.length ? undefined : THREAT_MESSAGES.noRollers);
  const total = impactSummary(all);
  const samples = all.some((row) => row.sample);
  const max = Math.max(0, ...all.flatMap((row) => [row.before, row.after].map((check) => (check && crossingsPerHour(check)) || 0)));
  const { rows, footer, sort, query, search } = useTableView(
    all.filter((row) => matches(row, result)),
    {
      fields: (row) => [row.roller.code, row.roller.cableCode, row.roller.span],
      values: { code: (row) => row.roller.code, installed: (row) => row.roller.installedAt, change: (row) => row.change, next: (row) => row.next?.date },
    },
  );
  const spans = successBySpan(observations, rollers).filter((row) => row.total > 0);

  if (!rollers.length)
    return (
      <div className="flex flex-col gap-4">
        <ThreatPageBar description={description} />
        <ThreatEmptyState title="No rollers to check yet" message={THREAT_MESSAGES.noRollers} />
      </div>
    );

  return (
    <div className="flex flex-col gap-4">
      <ThreatPageBar description={description} actions={<ActionButton label="Record a check" icon={Plus} disabledReason={blocked} onClick={() => setChecking(null)} />} />

      <MetricStrip
        title="Do the rollers keep animals away?"
        description="Compares how many animals crossed each cable before and after the rollers went on. Select a number to see those rollers."
        icon={ShieldCheck}
        info={
          <>
            <p>{`A roller is Working when at least ${IMPACT_CFG.workingDrop}% fewer animals cross per hour and no new damage is found. Any new damage means Not working.`}</p>
            <p>A count shows what happened, not why. Weather, food and the time of day also change how many animals cross.</p>
          </>
        }
        items={[
          { key: 'compared', label: 'Checked before and after', value: `${total.compared} of ${total.total}`, caption: 'Rollers that have a result', to: '?result=compared' },
          { key: 'working', label: 'Working', value: String(total.working), caption: `At least ${IMPACT_CFG.workingDrop}% fewer animals`, tone: total.working ? 'online' : 'default', to: '?result=working' },
          { key: 'attention', label: 'Need attention', value: String(total.attention), caption: 'Little or no improvement', tone: total.attention ? 'warning' : 'default', to: '?result=attention' },
          { key: 'overdue', label: 'Checks overdue', value: String(total.overdue), caption: 'Past the planned date', tone: total.overdue ? 'critical' : 'default', to: '?result=overdue' },
        ]}
      />

      <BentoCard title="How a check works" icon={ListChecks} bodyClassName="p-0">
        <ol className="grid grid-cols-1 gap-x-6 gap-y-4 p-4 md:grid-cols-3">
          {STEPS.map(([title, text], index) => (
            <li key={title} className="flex items-start gap-3">
              <span aria-hidden="true" className="flex size-6 shrink-0 items-center justify-center rounded-full bg-accent font-mono text-xs font-semibold text-foreground">
                {index + 1}
              </span>
              <span className="flex min-w-0 flex-col gap-0.5 pt-1 text-xs">
                <span className="font-semibold text-foreground">{title}</span>
                <span className="text-muted-foreground">{text}</span>
              </span>
            </li>
          ))}
        </ol>
      </BentoCard>

      <TableCard
        title="Result of each roller"
        icon={GitCompareArrows}
        description={samples ? 'Select a roller to compare its checks. Rows marked Sample show example numbers until a real check is recorded.' : 'Select a roller to compare its checks.'}
        label="Result of each roller"
        minWidth="min-w-[1080px]"
        toolbar={
          <TableToolbar count={`${footer.total} of ${all.length} rollers`}>
            <SearchField label="Search rollers" placeholder="Roller or cable" value={query} onChange={search} />
            <CardSelect label="Result" value={result} onChange={setResult} options={RESULTS} />
          </TableToolbar>
        }
        sort={sort}
        heads={[
          { label: 'Roller', sortKey: 'code', className: 'w-[17%]' },
          { label: 'Installed', sortKey: 'installed', first: 'desc', className: 'w-[12%]' },
          { label: 'Animals per hour', className: 'w-[26%]', info: 'How many animals crossed in one hour of watching. The last check before the installation is compared with the latest check after it.' },
          { label: 'Change', sortKey: 'change', first: 'asc', className: 'w-[11%]' },
          { label: 'Result', className: 'w-[15%]' },
          { label: 'Next check', sortKey: 'next' },
          { label: 'Actions', hidden: true, action: true },
        ]}
        footer={<TablePagination {...footer} range noun={['roller', 'rollers']} />}
      >
        {!rows.length && (
          <NoMatchRow
            columns={7}
            message="No roller matches these filters."
            onClear={() => {
              search('');
              setResult('all');
            }}
          />
        )}
        {rows.map(({ roller, before, after, change, result: outcome, next, sample }) => (
          <tr key={roller.key} className={ROW} onClick={() => navigate(impactPath(roller.code))}>
            <td className={TD}>
              <span className="flex flex-col items-start gap-0.5">
                <span className="flex items-center gap-2">
                  <Link to={impactPath(roller.code)} onClick={(event) => event.stopPropagation()} className={`${CODE_LINK} font-mono`}>
                    {roller.code}
                  </Link>
                  {sample && <SampleBadge />}
                </span>
                <span className="text-muted-foreground">Cable {roller.cableCode}</span>
              </span>
            </td>
            <td className={`${TD} text-foreground`}>{calendarDate(roller.installedAt)}</td>
            <td className={TD}>
              <ImpactBars before={before} after={after} max={max} />
            </td>
            <td className={cn(TD, change === null ? 'text-muted-foreground' : 'font-semibold text-foreground')}>{changeText(change)}</td>
            <td className={TD}>
              <ImpactBadge result={outcome} />
            </td>
            <td className={TD}>
              {next ? (
                <span className="flex flex-col">
                  <span className="text-foreground">{calendarDate(next.date)}</span>
                  <span className={next.overdue ? 'text-destructive' : 'text-muted-foreground'}>{next.overdue ? 'Overdue' : `${next.day} days after`}</span>
                </span>
              ) : (
                <span className="text-muted-foreground">All checks done</span>
              )}
            </td>
            <ActionCell>
              <RowMenu
                name={roller.code}
                items={[
                  { label: 'See before and after', icon: GitCompareArrows, to: impactPath(roller.code) },
                  { label: 'Record a check', icon: Plus, onClick: () => setChecking(roller.key), disabledReason: blocked },
                  { label: 'See roller', icon: Cylinder, to: rollerPath(roller.key) },
                ]}
              />
            </ActionCell>
          </tr>
        ))}
      </TableCard>

      {spans.length > 0 && (
        <Details title="Results per cable">
          <TableCard
            label="Results per cable"
            minWidth="min-w-[640px]"
            heads={[{ label: 'Cable span' }, { label: 'Rollers', align: 'right' }, { label: 'Checks', align: 'right' }, { label: 'Working', align: 'right' }, { label: 'Not working', align: 'right' }, { label: 'Share working', align: 'right' }]}
          >
            {spans.map((row) => (
              <tr key={row.key} className={ROW_STATIC}>
                <td className={TD}>
                  {row.cableId ? (
                    <Link to={cablePath(row.cableId)} className={CODE_LINK}>
                      <Cable aria-hidden="true" className="mr-1.5 inline size-3.5" />
                      {row.cableCode} · {row.span}
                    </Link>
                  ) : (
                    `${row.cableCode} · ${row.span}`
                  )}
                </td>
                {[row.rollers, row.total, row.successful, row.unsuccessful].map((value, index) => (
                  <td key={index} className={`${TD} text-right font-mono tabular-nums text-foreground`}>
                    {value}
                  </td>
                ))}
                <td className={`${TD} text-right font-mono font-semibold tabular-nums text-foreground`}>{row.successRate === null ? EMPTY_VALUE : `${row.successRate}%`}</td>
              </tr>
            ))}
          </TableCard>
        </Details>
      )}

      <CheckDialog open={checking !== undefined} onOpenChange={(open) => !open && setChecking(undefined)} rollers={rollers} rollerKey={checking ?? null} />
    </div>
  );
}
