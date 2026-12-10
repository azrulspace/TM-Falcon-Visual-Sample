import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ClipboardCheck } from 'lucide-react';
import { useSiteLabel } from '@/features/assets/hooks';
import { ActionButton } from '@/features/threats/ActionButton';
import { calendarDate } from '@/features/threats/calendarDate';
import { THREAT_MESSAGES } from '@/features/threats/config';
import { canThreat, threatPath } from '@/features/threats/rules';
import { ROW_STATIC, TD, TH } from '@/features/threats/tabs/table';
import { ThreatEmptyState } from '@/features/threats/ThreatEmptyState';
import { ThreatPageBar } from '@/features/threats/ThreatPageBar';
import type { ThreatDefinition } from '@/features/threats/types';
import { useUiMode } from '@/hooks/useUiMode';
import type { UserRole } from '@/lib/permissions';
import { cn, EMPTY_VALUE } from '@/lib/utils';
import { ConditionBadge, RollerCode } from './badges';
import { DETERRENT_CFG, DETERRENT_MESSAGES } from './config';
import { InspectionDialog } from './dialogs';
import { latestInspection } from './rules';
import { deterrentApi, useDeterrent, useRollers } from './store';

const FILTERS = ['All', ...DETERRENT_CFG.conditions, 'Not inspected'] as const;

/**
 * Roller inventory with condition monitoring: every installed roller, when it was installed and its
 * latest inspection. A new roller has no inspection yet. Inspect sets the status with a remark, and
 * a roller that needs maintenance can go on to a new installation request.
 */
export function RollerInventoryPage({ threat, role, description }: { threat: ThreatDefinition; role: UserRole; description: string }) {
  const navigate = useNavigate();
  const { isTablet } = useUiMode();
  const [params, setParams] = useSearchParams();
  const rollers = useRollers();
  const { inspections } = useDeterrent();
  const site = useSiteLabel();
  const [dialog, setDialog] = useState<{ rollerKey: string | null } | null>(null);
  const filter = FILTERS.find((item) => item === params.get('condition')) ?? 'All';
  const blocked = !deterrentApi.available ? DETERRENT_MESSAGES.notAvailable : !canThreat(role, threat.id, 'deterrent.observe') ? DETERRENT_MESSAGES.forbidden : undefined;
  const canRequest = canThreat(role, threat.id, 'preventive.request');
  const conditionOf = (key: string) => latestInspection(inspections, key)?.condition ?? null;
  const rows = rollers.map((row) => {
    const inspection = latestInspection(inspections, row.key);
    return { ...row, inspection, condition: inspection?.condition ?? ('Not inspected' as const) };
  });
  const shown = rows.filter((row) => filter === 'All' || row.condition === filter);
  const needWork = rows.filter((row) => row.condition === 'Needs maintenance').length;

  if (!rows.length) return <ThreatEmptyState title="No rollers" message={THREAT_MESSAGES.noRollers} />;

  return (
    <div className="flex flex-col gap-4">
      <ThreatPageBar
        description={description}
        meta={`${rows.length} roller ${rows.length === 1 ? 'record' : 'records'}, ${needWork} ${needWork === 1 ? 'needs' : 'need'} work.`}
        actions={<ActionButton label="Record inspection" icon={ClipboardCheck} disabledReason={blocked} onClick={() => setDialog({ rollerKey: null })} />}
      />

      <div role="group" aria-label="Condition" className="flex w-fit max-w-full items-center gap-1 overflow-x-auto rounded-lg border border-border bg-muted p-0.5 no-scrollbar">
        {FILTERS.map((item) => (
          <button
            key={item}
            type="button"
            aria-pressed={filter === item}
            onClick={() => {
              const next = new URLSearchParams(params);
              if (item === 'All') next.delete('condition');
              else next.set('condition', item);
              setParams(next, { replace: true });
            }}
            className={cn(
              'flex items-center gap-1.5 whitespace-nowrap rounded-md font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary',
              isTablet ? 'h-11 px-4 text-sm' : 'h-7 px-2.5 text-xs',
              filter === item ? 'bg-card font-semibold text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {item}
            <span className="font-mono tabular-nums text-muted-foreground">{item === 'All' ? rows.length : rows.filter((row) => row.condition === item).length}</span>
          </button>
        ))}
      </div>

      {!shown.length ? (
        <ThreatEmptyState title="No rollers" message={`No roller is marked ${filter.toLowerCase()}.`} />
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] border-collapse text-xs">
              <thead className="border-b border-border bg-muted">
                <tr>
                  <th className={TH}>Roller</th>
                  <th className={TH}>Cable span</th>
                  <th className={TH}>Installation date</th>
                  <th className={`${TH} text-right`}>Length</th>
                  <th className={TH}>Condition</th>
                  <th className={TH}>Last inspected</th>
                  <th className={TH}>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {shown.map((row) => (
                  <tr key={row.key} className={ROW_STATIC}>
                    <td className={TD}>
                      <RollerCode code={row.code} />
                    </td>
                    <td className={TD}>
                      <span className="flex flex-col">
                        <span className="font-mono text-foreground">{row.cableCode}</span>
                        <span className="text-muted-foreground">{site(row.siteId)}</span>
                      </span>
                    </td>
                    <td className={`${TD} text-foreground`}>{calendarDate(row.installedAt)}</td>
                    <td className={`${TD} text-right tabular-nums text-foreground`}>{row.lengthM === null ? EMPTY_VALUE : `${row.lengthM} m`}</td>
                    <td className={TD}>
                      <ConditionBadge condition={row.inspection?.condition ?? null} />
                    </td>
                    <td className={TD}>
                      {row.inspection ? (
                        <span className="flex flex-col" title={row.inspection.note || undefined}>
                          <span className="text-foreground">{calendarDate(row.inspection.inspectedAt)}</span>
                          <span className="max-w-56 truncate text-muted-foreground">{row.inspection.note || row.inspection.by.replace(' (sample)', '')}</span>
                        </span>
                      ) : (
                        <span className="text-muted-foreground">{EMPTY_VALUE}</span>
                      )}
                    </td>
                    <td className={TD}>
                      <span className="flex items-center justify-end">
                        <ActionButton variant="outline" label="Inspect" ariaLabel={`Record an inspection of ${row.code ?? row.cableCode}`} disabledReason={blocked} onClick={() => setDialog({ rollerKey: row.key })} />
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <InspectionDialog
        open={dialog !== null}
        onOpenChange={(open) => !open && setDialog(null)}
        rollers={rollers}
        rollerKey={dialog?.rollerKey ?? null}
        current={conditionOf}
        canRequest={canRequest}
        onRequestInstallation={(roller, remark) => navigate(`${threatPath(threat.id, 'preventive', 'requests')}?new=1&cable=${encodeURIComponent(roller.cableCode)}&reason=${encodeURIComponent(`Install again: ${remark}`)}`)}
      />
    </div>
  );
}
