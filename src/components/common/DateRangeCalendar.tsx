import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { WEEKDAY_LABELS, addMonths, compareMonths, isInRange, monthLabel, monthOf, monthWeeks, mytDay, pickDay, rangeLabel, type DateRange, type RangePick } from '@/lib/calendar';
import { getServerNow } from '@/lib/dateTime';
import { cn } from '@/lib/utils';

export interface DateRangeCalendarProps {
  value: DateRange | null;
  onChange: (range: DateRange) => void;
  /** How many months to show side by side. */
  months?: 1 | 2;
  /** Bigger day cells for touch. */
  touch?: boolean;
}

/** A calendar to pick a first and a last day. The last month shown is the current one; later days are off. */
export function DateRangeCalendar({ value, onChange, months = 2, touch = false }: DateRangeCalendarProps) {
  const today = mytDay(getServerNow());
  const thisMonth = monthOf(today);
  const [last, setLast] = useState(() => (value ? monthOf(value.to) : thisMonth));
  const [pick, setPick] = useState<RangePick | null>(value);
  const shown = Array.from({ length: months }, (_, index) => addMonths(last, index - months + 1));
  const atEnd = compareMonths(last, thisMonth) >= 0;

  const choose = (day: string) => {
    const next = pickDay(pick, day);
    setPick(next);
    if (next.to) onChange({ from: next.from, to: next.to });
  };

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:gap-6" data-testid="date-range-calendar">
      {shown.map((month, index) => (
        <div key={`${month.year}-${month.month}`}>
          <div className="mb-2 flex h-8 items-center justify-between">
            {index === 0 ? (
              <Button variant="ghost" size="icon-sm" aria-label="Previous month" onClick={() => setLast(addMonths(last, -1))}>
                <ChevronLeft className="size-4" />
              </Button>
            ) : (
              <span className="size-8" aria-hidden="true" />
            )}
            <span className="text-sm font-semibold text-foreground">{monthLabel(month)}</span>
            {index === shown.length - 1 ? (
              <Button variant="ghost" size="icon-sm" aria-label="Next month" disabled={atEnd} onClick={() => setLast(addMonths(last, 1))}>
                <ChevronRight className="size-4" />
              </Button>
            ) : (
              <span className="size-8" aria-hidden="true" />
            )}
          </div>
          <table className="border-collapse text-xs">
            <thead>
              <tr>
                {WEEKDAY_LABELS.map((label) => (
                  <th key={label} scope="col" className="h-8 font-medium text-muted-foreground">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {monthWeeks(month).map((week, weekIndex) => (
                <tr key={weekIndex}>
                  {week.map((day, dayIndex) => {
                    if (!day) return <td key={dayIndex} />;
                    const edge = day === pick?.from || day === pick?.to;
                    return (
                      <td key={day} className={cn('p-0', isInRange(day, pick) && 'bg-muted')}>
                        <button
                          type="button"
                          disabled={day > today}
                          aria-pressed={isInRange(day, pick)}
                          aria-current={day === today ? 'date' : undefined}
                          aria-label={rangeLabel({ from: day, to: day })}
                          onClick={() => choose(day)}
                          className={cn(
                            'flex items-center justify-center rounded-md font-mono tabular-nums text-foreground transition-colors hover:bg-muted focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary disabled:pointer-events-none disabled:text-muted-foreground disabled:opacity-40',
                            touch ? 'size-11' : 'size-8',
                            day === today && 'font-bold',
                            edge && 'bg-primary text-primary-foreground hover:bg-primary',
                          )}
                        >
                          {Number(day.slice(8))}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}
