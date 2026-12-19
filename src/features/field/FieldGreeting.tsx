import { useMemo } from 'react';
import { usePreventive } from '@/features/preventive/store';
import { todayMyt } from '@/features/preventive/rules';
import { getServerNow } from '@/lib/dateTime';
import { calendarDate } from '@/features/threats/calendarDate';
import { useFieldSiteId, useSession, useTasks } from './hooks';
import { homeSummary } from './rules';

/**
 * Top of the field Home for the person in use: their name, team and the day, and three figures that
 * are theirs or their team's (tasks today, own requests still open, installations in the next 7 days).
 */
export function FieldGreeting() {
  const { actualUser, team } = useSession();
  const siteId = useFieldSiteId();
  const tasks = useTasks(team);
  const { requests } = usePreventive();
  const today = todayMyt(getServerNow());
  const me = actualUser?.name ?? '';
  const summary = useMemo(() => homeSummary(tasks, requests, { me, team, siteId, today }), [tasks, requests, me, team, siteId, today]);
  const cells = [
    { label: 'Tugas hari ini', value: summary.today },
    { label: 'Request saya berjalan', value: summary.myOpenRequests },
    { label: 'Jadwal 7 hari', value: summary.nextWeek },
  ];

  return (
    <section aria-label="Ringkasan saya" className="rounded-xl border border-border bg-card p-4 shadow-xs">
      <p className="text-xs text-muted-foreground">{calendarDate(today)}</p>
      <h2 className="text-sm font-semibold text-foreground">
        Halo, {me || 'tim lapangan'}
        {team ? <span className="font-normal text-muted-foreground"> · {team}</span> : null}
      </h2>
      <dl className="mt-3 grid grid-cols-3 gap-2">
        {cells.map((cell) => (
          <div key={cell.label} className="rounded-lg bg-muted px-2.5 py-2">
            <dt className="text-xs text-muted-foreground">{cell.label}</dt>
            <dd className="text-2xl font-bold tabular-nums text-foreground">{cell.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
