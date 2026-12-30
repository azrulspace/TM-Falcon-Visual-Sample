import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Cable, Cylinder, ListChecks, Plus, ShieldCheck } from 'lucide-react';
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
import { EMPTY_VALUE } from '@/lib/utils';
import { ImpactBadge, SampleBadge } from './badges';
import { ObservationDialog } from './dialogs';
import { dayOfObservation, IMPACT_CFG, impactSummary, OBSERVE_DAYS_TEXT, RESULT_LABELS, type ImpactResult } from './impact';
import { StoppedBar } from './ImpactBars';
import { ObservationTable } from './ObservationTable';
import { deterrentBlocked } from './RollerInventoryPage';
import { successBySpan } from './rules';
import { useDeterrent, useImpact, useRollers } from './store';

const STEPS = [
  ['Watch the roller', 'A person stands at the cable for a while, for example one hour.'],
  ['Count the animals', 'How many turned back at the roller, and how many still got across.'],
  ['See the average', `The result is the average of every observation. From ${IMPACT_CFG.workingShare}% turned back, the roller works.`],
] as const;

type ResultFilter = ImpactResult | 'all' | 'observed' | 'attention' | 'overdue';
const RESULTS: ReadonlyArray<{ value: ResultFilter; label: string }> = [
  { value: 'all', label: 'Every result' },
  { value: 'observed', label: 'Has observations' },
  { value: 'attention', label: 'Needs attention' },
  { value: 'overdue', label: 'Observation overdue' },
  ...(Object.keys(RESULT_LABELS) as ImpactResult[]).map((value) => ({ value, label: RESULT_LABELS[value] })),
];
/** The same rules as `impactSummary`, so a figure and the rows it opens agree. */
const matches = (row: ReturnType<typeof useImpact>[number], filter: ResultFilter) => {
  const attention = row.result === 'partly' || row.result === 'not_working';
  if (filter === 'all') return true;
  if (filter === 'observed') return row.records.length > 0;
  if (filter === 'attention') return attention;
  if (filter === 'overdue') return Boolean(row.next?.overdue);
  return row.result === filter;
};

/** Effectiveness: what the observations since the installation say about each roller, and the records behind it. */
export function EffectivenessPage({ role, description }: { role: UserRole; description: string }) {
  const navigate = useNavigate();
  const rollers = useRollers();
  const { observations } = useDeterrent();
  const all = useImpact();
  const [params, setParams] = useSearchParams();
  const result = RESULTS.find((item) => item.value === params.get('result'))?.value ?? 'all';
  const setResult = (next: ResultFilter) => setParams(next === 'all' ? {} : { result: next }, { replace: true });
  /** The roller to observe, null for the page button, undefined while the dialog is closed. */
  const [observing, setObserving] = useState<string | null | undefined>(undefined);
  const blocked = deterrentBlocked(role) ?? (rollers.length ? undefined : THREAT_MESSAGES.noRollers);
  const total = impactSummary(all);
  const samples = all.some((row) => row.sample);
  const records = useMemo(() => all.flatMap((row) => row.records), [all]);
  const { rows, footer, sort, query, search } = useTableView(
    all.filter((row) => matches(row, result)),
    {
      fields: (row) => [row.roller.code, row.roller.cableCode, row.roller.span],
      values: { code: (row) => row.roller.code, installed: (row) => row.roller.installedAt, share: (row) => row.summary.share, count: (row) => row.summary.observations, next: (row) => row.next?.date },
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
      <ThreatPageBar description={description} actions={<ActionButton label="Record an observation" icon={Plus} disabledReason={blocked} onClick={() => setObserving(null)} />} />

      <MetricStrip
        title="Do the rollers keep animals away?"
        description="The average of every observation since the rollers went on. Select a number to see those rollers."
        icon={ShieldCheck}
        info={
          <>
            <p>{`Working means that at least ${IMPACT_CFG.workingShare}% of the animals turned back. From ${IMPACT_CFG.partlyShare}% it is Partly working, and below that Not working. New damage at the latest visit always means Not working.`}</p>
            <p>No count from before the installation is needed. More observations give a more reliable average.</p>
          </>
        }
        items={[
          { key: 'share', label: 'Animals that turned back', value: total.all.share === null ? 'Not yet' : `${total.all.share}%`, caption: total.all.share === null ? 'No animals counted yet' : `${total.all.turnedBack} of ${total.all.turnedBack + total.all.crossed} animals, ${total.all.observations} ${total.all.observations === 1 ? 'observation' : 'observations'}`, tone: 'info' },
          { key: 'working', label: 'Rollers working', value: `${total.working} of ${total.total}`, caption: `At least ${IMPACT_CFG.workingShare}% turned back`, tone: total.working ? 'online' : 'default', to: '?result=working' },
          { key: 'attention', label: 'Need attention', value: String(total.attention), caption: 'Partly or not working', tone: total.attention ? 'warning' : 'default', to: '?result=attention' },
          { key: 'overdue', label: 'Observations overdue', value: String(total.overdue), caption: `Planned ${OBSERVE_DAYS_TEXT} days after`, tone: total.overdue ? 'critical' : 'default', to: '?result=overdue' },
        ]}
      />

      <BentoCard title="How the result is worked out" icon={ListChecks} bodyClassName="p-0">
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
        icon={ShieldCheck}
        description={samples ? 'Select a roller to see its observations. Rows marked Sample show example numbers until a real observation is recorded.' : 'Select a roller to see its observations.'}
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
          { label: 'Observations', sortKey: 'count', first: 'desc', className: 'w-[11%]' },
          { label: 'Animals that turned back', sortKey: 'share', first: 'desc', className: 'w-[24%]', info: 'Of all animals that reached the roller, how many turned back. The average over every observation since the installation.' },
          { label: 'Got across per hour', align: 'right', info: 'The average number of animals that still got across in one hour of watching.' },
          { label: 'Result', className: 'w-[15%]' },
          { label: 'Next observation', sortKey: 'next' },
          { label: 'Actions', hidden: true, action: true },
        ]}
        footer={<TablePagination {...footer} range noun={['roller', 'rollers']} />}
      >
        {!rows.length && (
          <NoMatchRow
            columns={8}
            message="No roller matches these filters."
            onClear={() => {
              search('');
              setResult('all');
            }}
          />
        )}
        {rows.map(({ roller, summary, result: outcome, next, sample }) => (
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
              <span className="flex flex-col">
                <span className="font-mono font-semibold tabular-nums text-foreground">{summary.observations}</span>
                {summary.lastAt && <span className="text-muted-foreground">Last {calendarDate(dayOfObservation(summary.lastAt))}</span>}
              </span>
            </td>
            <td className={TD}>
              <StoppedBar summary={summary} />
            </td>
            <td className={`${TD} text-right font-mono tabular-nums text-foreground`}>{summary.perHour ?? EMPTY_VALUE}</td>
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
                <span className="text-muted-foreground">All done</span>
              )}
            </td>
            <ActionCell>
              <RowMenu
                name={roller.code}
                items={[
                  { label: 'See effectiveness', icon: ShieldCheck, to: impactPath(roller.code) },
                  { label: 'Record an observation', icon: Plus, onClick: () => setObserving(roller.key), disabledReason: blocked },
                  { label: 'See roller', icon: Cylinder, to: rollerPath(roller.key) },
                ]}
              />
            </ActionCell>
          </tr>
        ))}
      </TableCard>

      <ObservationTable
        title="Observation records"
        description="Every visit behind these results, newest first. Select one to see all details."
        observations={records}
        rollers={rollers}
        emptyAction={<ActionButton variant="outline" label="Record an observation" icon={Plus} disabledReason={blocked} onClick={() => setObserving(null)} />}
      />

      {spans.length > 0 && (
        <Details title="Results per cable">
          <TableCard
            label="Results per cable"
            minWidth="min-w-[640px]"
            heads={[{ label: 'Cable span' }, { label: 'Rollers', align: 'right' }, { label: 'Observations', align: 'right' }, { label: 'Working', align: 'right' }, { label: 'Not working', align: 'right' }, { label: 'Share working', align: 'right' }]}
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

      <ObservationDialog open={observing !== undefined} onOpenChange={(open) => !open && setObserving(undefined)} rollers={rollers} rollerKey={observing ?? null} />
    </div>
  );
}
