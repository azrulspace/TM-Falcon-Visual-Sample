import { useState } from 'react';
import {  ScanSearch } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';

/** Show in charts: lists what it will set first, and changes the view only on Show. */
export function ShowInCharts({ changes, onApply, label = 'Show in charts' }: { changes: readonly string[]; onApply: () => void; label?: string }) {
  const { isTablet } = useUiMode();
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={<Button size="sm" className={cn('gap-1.5 font-semibold', isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs')} />}>
        <ScanSearch className="size-3.5" />
        {label}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 border border-border p-3 text-xs">
        <p className="font-semibold text-foreground">The charts will change to</p>
        <ul className="mt-2 flex flex-col gap-1 text-foreground">
          {changes.map((line) => (
            <li key={line} className="flex gap-2">
              <span aria-hidden="true" className="mt-1.5 size-1 shrink-0 rounded-full bg-primary" />
              {line}
            </li>
          ))}
        </ul>
        <p className="mt-2 text-muted-foreground">Return to my view brings back what you had.</p>
        <div className="mt-3 flex justify-end gap-2">
          <Button variant="outline" size="sm" className="h-8 px-3 text-xs" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button
            size="sm"
            className="h-8 px-3 text-xs font-semibold"
            onClick={() => {
              setOpen(false);
              onApply();
            }}
          >
            Show
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{title}</h3>
      {children}
    </section>
  );
}

export function Facts({ rows }: { rows: ReadonlyArray<{ label: string; value: string }> }) {
  return (
    <dl className="divide-y divide-border rounded-lg border border-border">
      {rows.map((row) => (
        <div key={row.label} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 px-3 py-2">
          <dt className="text-muted-foreground">{row.label}</dt>
          <dd className={cn('text-right tabular-nums text-foreground', /^\d/.test(row.value) && 'font-mono')}>{row.value.replace(/\b\d{4,}\b/g, (n) => Number(n).toLocaleString('en-US'))}</dd>
        </div>
      ))}
    </dl>
  );
}
