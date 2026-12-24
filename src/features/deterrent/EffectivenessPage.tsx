import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Cable, Cylinder, GitCompareArrows, Plus, ShieldCheck } from 'lucide-react';
import { BENTO_PANEL, BENTO_SHELL, Details, MetricStrip } from '@/components/common/Bento';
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
import { ofSite } from '@/features/sites/rules';
import { cn, EMPTY_VALUE } from '@/lib/utils';
import { ImpactBadge, SampleBadge } from './badges';
import { CheckDialog } from './dialogs';
import { crossingsPerHour, IMPACT_CFG, impactSummary, RESULT_LABELS, sampleNote, type ImpactResult } from './impact';
import { changeText, ImpactBars } from './ImpactBars';
import { deterrentBlocked } from './RollerInventoryPage';
import { successBySpan } from './rules';
import { useDeterrent, useImpact, useRollers } from './store';

const STEPS = [
  ['Count before', 'Watch the cable for up to an hour before the rollers go on. Record it in the installation form.'],
  ['Install the rollers', 'The installation date splits the counts into before and after.'],
  ['Count after', `Do the same check ${IMPACT_CFG.checkDays.join(', ')} days later. The result updates by itself.`],
] as const;

const RESULTS: ReadonlyArray<{ value: ImpactResult | 'all'; label: string }> = [{ value: 'all', label: 'Every result' }, ...(Object.keys(RESULT_LABELS) as ImpactResult[]).map((value) => ({ value, label: RESULT_LABELS[value] }))];

/** Effectiveness: each installation with the crossings counted before and after it. */
export function EffectivenessPage({ role, siteId, siteName, description }: { role: UserRole; siteId: string | undefined; siteName: string; description: string }) {
  const navigate = useNavigate();
  const rollers = ofSite(useRollers(), siteId);
  const { observations } = useDeterrent();
  const all = useImpact().filter((row) => row.roller.siteId === siteId);
  const [result, setResult] = useState<ImpactResult | 'all'>('all');
  /** The roller to check, null for the page button, undefined while the dialog is closed. */
  const [checking, setChecking] = useState<string | null | undefined>(undefined);
  const blocked = deterrentBlocked(role) ?? (rollers.length ? undefined : THREAT_MESSAGES.noRollers);
  const total = impactSummary(all);
  const note = sampleNote(all);
  const samples = all.some((row) => row.sample);
  const max = Math.max(0, ...all.flatMap((row) => [row.before, row.after].map((check) => (check && crossingsPerHour(check)) || 0)));
  const { rows, footer, sort, query, search } = useTableView(
    all.filter((row) => result === 'all' || row.result === result),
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
        <ThreatEmptyState title="Nothing to compare yet" message={THREAT_MESSAGES.noneAtSite('rollers', siteName)} />
      </div>
    );

  return (
    <div className="flex flex-col gap-4">
      <ThreatPageBar description={description} actions={<ActionButton label="Record a check" icon={Plus} disabledReason={blocked} onClick={() => setChecking(null)} />} />

      <section aria-label="How it works" className={BENTO_SHELL}>
        <ol className={cn(BENTO_PANEL, 'grid grid-cols-1 divide-y divide-border md:grid-cols-3 md:divide-x md:divide-y-0')}>
          {STEPS.map(([title, text], index) => (
            <li key={title} className="flex items-start gap-3 p-4">
              <span aria-hidden="true" className="flex size-6 shrink-0 items-center justify-center rounded-full bg-accent font-mono text-xs font-semibold text-foreground">
                {index + 1}
              </span>
              <span className="flex min-w-0 flex-col gap-0.5 text-xs">
                <span className="font-semibold text-foreground">{title}</span>
                <span className="text-muted-foreground">{text}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>

      <MetricStrip
        title="Do the rollers keep animals away?"
        description={note ?? 'From the counts before and after each installation.'}
        action={note && <SampleBadge />}
        icon={ShieldCheck}
        info={
          <>
            <p>{`Working means at least ${IMPACT_CFG.workingDrop}% fewer animals cross per hour and no new damage was found. Any new damage means not working.`}</p>
            <p>A count shows what happened, not why. Weather, food and the time of day also change how many animals cross.</p>
          </>
        }
        items={[
          { key: 'compared', label: 'Compared', value: `${total.compared} of ${total.total}`, caption: 'Installations with a check before and after' },
          { key: 'working', label: 'Working', value: String(total.working), caption: `${IMPACT_CFG.workingDrop}% fewer crossings or better`, tone: 'online' },
          { key: 'attention', label: 'Need attention', value: String(total.attention), caption: 'Little or no improvement', tone: total.attention ? 'warning' : 'default' },
          { key: 'overdue', label: 'Checks overdue', value: String(total.overdue), caption: 'Past their planned day', tone: total.overdue ? 'critical' : 'default' },
        ]}
      />

      <TableCard
        title="Before and after each installation"
        icon={GitCompareArrows}
        description={samples ? 'Rows marked Sample show example counts until a real check is recorded.' : 'Animals that crossed per hour of watching.'}
        label="Before and after each installation"
        minWidth="min-w-[1080px]"
        toolbar={
          <TableToolbar count={`${footer.total} of ${all.length} installations`}>
            <SearchField label="Search installations" placeholder="Roller or cable" value={query} onChange={search} />
            <CardSelect label="Result" value={result} onChange={setResult} options={RESULTS} />
          </TableToolbar>
        }
        sort={sort}
        heads={[
          { label: 'Roller', sortKey: 'code', className: 'w-[17%]' },
          { label: 'Installed', sortKey: 'installed', first: 'desc', className: 'w-[12%]' },
          { label: 'Crossings per hour', className: 'w-[26%]', info: 'Animals that crossed, divided by the time a person watched. The latest check after is compared with the last one before.' },
          { label: 'Change', sortKey: 'change', first: 'asc', className: 'w-[11%]' },
          { label: 'Result', className: 'w-[15%]' },
          { label: 'Next check', sortKey: 'next' },
          { label: 'Actions', hidden: true, action: true },
        ]}
        footer={<TablePagination {...footer} range noun={['installation', 'installations']} />}
      >
        {!rows.length && (
          <NoMatchRow
            columns={7}
            message="No installation matches these filters."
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
            <td className={cn(TD, 'font-semibold', change === null ? 'text-muted-foreground' : change < 0 ? 'text-status-online' : 'text-destructive')}>{changeText(change)}</td>
            <td className={TD}>
              <ImpactBadge result={outcome} />
            </td>
            <td className={TD}>
              {next ? (
                <span className="flex flex-col">
                  <span className="text-foreground">{calendarDate(next.date)}</span>
                  <span className={next.overdue ? 'text-destructive' : 'text-muted-foreground'}>{next.overdue ? 'Overdue' : `Day ${next.day}`}</span>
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
        <Details title="Success rate per cable span, from recorded checks">
          <TableCard
            label="Success rate per cable span"
            minWidth="min-w-[640px]"
            heads={[{ label: 'Cable span' }, { label: 'Rollers', align: 'right' }, { label: 'Checks', align: 'right' }, { label: 'Successful', align: 'right' }, { label: 'Unsuccessful', align: 'right' }, { label: 'Success rate', align: 'right' }]}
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
