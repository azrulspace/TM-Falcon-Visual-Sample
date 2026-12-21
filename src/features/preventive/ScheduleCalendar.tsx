import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { addMonths, monthLabel, monthOf, monthWeeks, WEEKDAY_LABELS } from '@/lib/calendar';
import { cn } from '@/lib/utils';
import { requestPath } from './paths';
import { dueState } from './rules';
import type { InstallationRequest } from './types';

/**
 * Month view of the schedule: each scheduled installation on its date, with its team, and late
 * ones named. Opens on the month of the earliest installation, or this month when none.
 */
export function ScheduleCalendar({ scheduled, today }: { scheduled: InstallationRequest[]; today: string }) {
  const [month, setMonth] = useState(() => monthOf(scheduled[0]?.plannedFor ?? today));
  const byDay = new Map<string, InstallationRequest[]>();
  for (const item of scheduled) byDay.set(item.plannedFor!, [...(byDay.get(item.plannedFor!) ?? []), item]);
  const inMonth = scheduled.filter((item) => item.plannedFor!.startsWith(`${month.year}-${String(month.month).padStart(2, '0')}`)).length;

  return (
    <div className="flex flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon-sm" aria-label="Previous month" onClick={() => setMonth((current) => addMonths(current, -1))}>
            <ChevronLeft className="size-3.5" />
          </Button>
          <h3 className="min-w-36 text-center text-sm font-semibold text-foreground" aria-live="polite">
            {monthLabel(month)}
          </h3>
          <Button variant="ghost" size="icon-sm" aria-label="Next month" onClick={() => setMonth((current) => addMonths(current, 1))}>
            <ChevronRight className="size-3.5" />
          </Button>
        </div>
        <span className="text-xs text-muted-foreground">{`${inMonth} ${inMonth === 1 ? 'installation' : 'installations'} this month`}</span>
      </div>
      <div className="overflow-x-auto">
        <table aria-label={`Installations in ${monthLabel(month)}`} className="w-full min-w-[720px] table-fixed border-collapse text-xs">
          <thead>
            <tr className="border-b border-border bg-muted">
              {WEEKDAY_LABELS.map((day) => (
                <th key={day} scope="col" className="px-2 py-2 text-left font-semibold uppercase tracking-wider text-muted-foreground">
                  {day}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {monthWeeks(month).map((week, row) => (
              <tr key={row} className="border-b border-border last:border-b-0">
                {week.map((day, column) => (
                  <td key={day ?? `empty-${row}-${column}`} className={cn('h-24 border-r border-border p-1.5 align-top last:border-r-0', !day && 'bg-muted')}>
                    {day && (
                      <>
                        <span className={cn('inline-flex size-6 items-center justify-center rounded-full font-mono tabular-nums', day === today ? 'bg-primary font-semibold text-primary-foreground' : 'text-muted-foreground')}>{Number(day.slice(8))}</span>
                        <ul className="mt-1 space-y-1">
                          {(byDay.get(day) ?? []).map((item) => {
                            const late = dueState(day, today).state === 'overdue';
                            return (
                              <li key={item.id}>
                                <Link
                                  to={requestPath(item.id)}
                                  title={`${item.id}${item.assignedTeam ? `, ${item.assignedTeam}` : ''}${late ? ', late' : ''}`}
                                  className={cn(
                                    'block truncate rounded-md border px-1.5 py-0.5 focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary',
                                    late ? 'border-status-offline-border bg-status-offline-tint text-status-offline' : 'border-status-info-border bg-status-info-tint text-status-info',
                                  )}
                                >
                                  <span className="font-mono font-semibold">{item.id}</span>
                                  {item.assignedTeam && <span className="block truncate text-foreground">{item.assignedTeam}</span>}
                                </Link>
                              </li>
                            );
                          })}
                        </ul>
                      </>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
