import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, Gauge, Plus } from 'lucide-react';
import type { FalconEvent } from '@/data/events';
import { ActionButton } from '@/features/threats/ActionButton';
import { calendarDate } from '@/features/threats/calendarDate';
import { THREAT_MESSAGES } from '@/features/threats/config';
import { canThreat } from '@/features/threats/rules';
import { StatStrip } from '@/features/threats/tabs/charts';
import { Section } from '@/features/threats/tabs/Section';
import { ROW_STATIC, TD, TH } from '@/features/threats/tabs/table';
import { ThreatEmptyState } from '@/features/threats/ThreatEmptyState';
import { ThreatPageBar } from '@/features/threats/ThreatPageBar';
import type { ThreatDefinition } from '@/features/threats/types';
import type { UserRole } from '@/lib/permissions';
import { cn, EMPTY_VALUE } from '@/lib/utils';
import { RollerCode } from './badges';
import { CROSSING_LABELS, DETERRENT_MESSAGES } from './config';
import { ObservationDialog } from './dialogs';
import { crossingSummary } from './rules';
import { deterrentApi, useDeterrent, useRollers } from './store';

/**
 * Roller effectiveness from observed crossing attempts: how many the rollers stopped, per roller,
 * then the observations themselves. It reports what was seen and claims no cause.
 */
export function EffectivenessPage({ threat, events, role, description }: { threat: ThreatDefinition; events: FalconEvent[]; role: UserRole; description: string }) {
  const rollers = useRollers();
  const { observations } = useDeterrent();
  const [open, setOpen] = useState(false);
  const blocked = !deterrentApi.available
    ? DETERRENT_MESSAGES.notAvailable
    : !canThreat(role, threat.id, 'deterrent.observe')
      ? DETERRENT_MESSAGES.forbidden
      : !rollers.length
        ? THREAT_MESSAGES.noRollers
        : undefined;
  const total = crossingSummary(observations);
  const perRoller = rollers
    .map((row) => ({ row, ...crossingSummary(observations.filter((item) => item.rollerKey === row.key)) }))
    .filter((item) => item.total > 0)
    .sort((a, b) => b.total - a.total);
  const log = [...observations].sort((a, b) => b.observedAt.localeCompare(a.observedAt) || b.at.localeCompare(a.at));
  const add = <ActionButton label="Record observation" icon={Plus} disabledReason={blocked} onClick={() => setOpen(true)} />;
  const dialog = <ObservationDialog open={open} onOpenChange={setOpen} rollers={rollers} events={events} />;

  if (!observations.length)
    return (
      <>
        <ThreatEmptyState title="No observations" message={THREAT_MESSAGES.noObservations} action={add} />
        {dialog}
      </>
    );

  return (
    <div className="flex flex-col gap-4">
      <ThreatPageBar description={description} meta="Based on recorded observations only, so a small count says little." actions={add} />

      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
        <StatStrip
          items={[
            { label: 'Crossing attempts observed', value: total.total },
            { label: CROSSING_LABELS.unsuccessful, value: total.unsuccessful },
            { label: CROSSING_LABELS.successful, value: total.successful },
            { label: 'Stopped by rollers', value: total.stoppedShare === null ? EMPTY_VALUE : `${total.stoppedShare}%` },
          ]}
        />
      </div>

      <Section title="By roller" icon={Gauge}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-xs">
            <thead className="border-b border-border bg-muted">
              <tr>
                <th className={TH}>Roller</th>
                <th className={TH}>Cable span</th>
                <th className={`${TH} text-right`}>Attempts</th>
                <th className={`${TH} text-right`}>Unsuccessful</th>
                <th className={`${TH} text-right`}>Successful</th>
                <th className={`${TH} w-64`}>Stopped</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {perRoller.map((item) => (
                <tr key={item.row.key} className={ROW_STATIC}>
                  <td className={TD}>
                    <RollerCode code={item.row.code} />
                  </td>
                  <td className={`${TD} font-mono text-foreground`}>{item.row.cableCode}</td>
                  <td className={`${TD} text-right tabular-nums text-foreground`}>{item.total}</td>
                  <td className={`${TD} text-right tabular-nums text-foreground`}>{item.unsuccessful}</td>
                  <td className={`${TD} text-right tabular-nums text-foreground`}>{item.successful}</td>
                  <td className={TD}>
                    <span className="flex items-center gap-3">
                      <span className="h-2 w-40 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                        <span className="block h-full rounded-full bg-status-online" style={{ width: `${item.stoppedShare}%` }} />
                      </span>
                      <span className="font-mono tabular-nums text-foreground">{item.stoppedShare}%</span>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section title="Crossing observations" icon={Eye} meta={<span className="text-xs text-muted-foreground">{log.length} recorded</span>}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse text-xs">
            <thead className="border-b border-border bg-muted">
              <tr>
                <th className={TH}>Observed</th>
                <th className={TH}>Result</th>
                <th className={TH}>Cable span</th>
                <th className={`${TH} text-right`}>Animals</th>
                <th className={TH}>Event</th>
                <th className={TH}>Note</th>
                <th className={TH}>By</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {log.map((item) => {
                const row = rollers.find((entry) => entry.key === item.rollerKey);
                const event = events.find((entry) => entry.id === item.sourceEventId);
                return (
                  <tr key={item.id} className={ROW_STATIC}>
                    <td className={`${TD} text-foreground`}>{calendarDate(item.observedAt)}</td>
                    <td className={TD}>
                      <span
                        className={cn(
                          'inline-flex h-6 items-center rounded-[6px] border px-2 font-medium',
                          item.result === 'unsuccessful' ? 'border-status-online-border bg-status-online-tint text-status-online' : 'border-status-warning-border bg-status-warning-tint text-status-warning',
                        )}
                      >
                        {CROSSING_LABELS[item.result]}
                      </span>
                    </td>
                    <td className={`${TD} font-mono text-foreground`}>{row?.cableCode ?? 'Removed roller'}</td>
                    <td className={`${TD} text-right tabular-nums text-foreground`}>{item.animals}</td>
                    <td className={TD}>
                      {item.sourceEventId ? (
                        <Link to={`/events/${event?.uuid ?? item.sourceEventId}`} className="font-mono text-link hover:underline">
                          {item.sourceEventId}
                        </Link>
                      ) : (
                        <span className="text-muted-foreground">{EMPTY_VALUE}</span>
                      )}
                    </td>
                    <td className="max-w-72 truncate px-4 py-2 text-muted-foreground" title={item.note || undefined}>
                      {item.note || EMPTY_VALUE}
                    </td>
                    <td className={`${TD} text-muted-foreground`}>{item.by.replace(' (sample)', '')}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Section>
      {dialog}
    </div>
  );
}
