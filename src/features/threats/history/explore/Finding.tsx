import { useState } from 'react';
import { ScanSearch } from 'lucide-react';
import { MeterRow } from '@/components/common/Bento';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';
import type { ExploreFinding } from './model';

/** Show in charts: lists what it will set first, and changes the view only on Show. */
export function ShowInCharts({ changes, onApply }: { changes: readonly string[]; onApply: () => void }) {
  const { isTablet } = useUiMode();
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={<Button variant="outline" size="sm" className={cn('gap-1.5 font-medium', isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs')} />}>
        <ScanSearch className="size-3.5" />
        Show in charts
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

/** One finding in the side panel: what it is about, the sentence, the two figures as bars, and Show in charts. */
export function FindingCard({ finding, shown, onApply }: { finding: ExploreFinding; shown: boolean; onApply: () => void }) {
  const max = Math.max(finding.group.value, finding.other.value) || 1;
  return (
    <li className="flex flex-col gap-2.5 rounded-lg border border-border bg-card p-3">
      <div className="flex flex-wrap items-center gap-1.5 text-muted-foreground">
        <span className="rounded-md border border-border px-1.5">{finding.fieldLabel}</span>
        {shown && <span className="rounded-md border border-status-info-border bg-status-info-tint px-1.5 text-status-info">Shown above the charts</span>}
      </div>
      <p className="text-sm font-semibold text-foreground">{finding.sentence}</p>
      <ul aria-label={`${finding.noun}: ${finding.group.label} ${finding.group.text}, ${finding.other.label} ${finding.other.text}`} className="flex flex-col gap-1.5">
        <MeterRow label={finding.group.label} value={finding.group.text} share={(finding.group.value / max) * 100} strong />
        <MeterRow label={finding.other.label} value={finding.other.text} share={(finding.other.value / max) * 100} tone="bg-muted-foreground" />
      </ul>
      <p className="text-muted-foreground">
        {`${finding.noun.charAt(0).toUpperCase()}${finding.noun.slice(1)} · ${finding.basis}`}
      </p>
      <div className="flex justify-end">
        <ShowInCharts changes={finding.changes} onApply={onApply} />
      </div>
    </li>
  );
}
