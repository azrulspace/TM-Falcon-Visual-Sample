import { useRef, useState } from 'react';
import { Cpu, History, ShieldAlert, Tag as TagIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { formatAbsoluteMYT } from '@/lib/dateTime';
import { cn } from '@/lib/utils';
import { useTagAudit, useTagState } from '../hooks';
import { describeAudit } from '../rules';
import { TagDialogContent } from '../TagDialogContent';
import { TagRelativeTime } from '../TagRelativeTime';
import type { AuditEntry } from '../types';
import { BulkSummary } from './BulkSummary';

type Filter = 'all' | 'tags' | 'risk';
const PAGE = 8;

const isRisk = (entry: AuditEntry) => entry.action === 'risk.reviewed';

/** Asset history: a read only projection of the audit trail (Run 2, section 4.5). */
export function AssetHistoryCard({ assetId }: { assetId: string }) {
  const doc = useTagState();
  const entries = useTagAudit({ assetId });
  const [filter, setFilter] = useState<Filter>('all');
  const [shown, setShown] = useState(PAGE);
  const [bulkId, setBulkId] = useState<string | null>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const filtered = entries.filter((entry) => filter === 'all' || (filter === 'risk' ? isRisk(entry) : !isRisk(entry)));
  const bulk = bulkId ? doc.bulkActions.find((item) => item.id === bulkId) : undefined;

  return (
    <section aria-label="Tag and risk history" className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
      <div className="flex min-h-12 flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2">
        <div className="flex items-center gap-1.5">
          <History className="size-4 text-primary" />
          <h3 className="text-sm font-semibold text-foreground">Tag and risk history</h3>
        </div>
        <div role="radiogroup" aria-label="History type" className="flex gap-1 rounded-lg border border-border bg-muted p-0.5">
          {(
            [
              ['all', 'All'],
              ['tags', 'Tags'],
              ['risk', 'Risk'],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={filter === value}
              onClick={() => {
                setFilter(value);
                setShown(PAGE);
              }}
              className={cn(
                'h-7 rounded-md px-3 text-xs font-medium outline-none focus-visible:ring-1 focus-visible:ring-primary',
                filter === value ? 'bg-card font-semibold text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {filtered.length === 0 ? (
        <p className="p-4 text-xs text-muted-foreground">No changes yet.</p>
      ) : (
        <ol className="divide-y divide-border">
          {filtered.slice(0, shown).map((entry) => {
            const Icon = isRisk(entry) ? ShieldAlert : entry.actor === 'System' ? Cpu : TagIcon;
            return (
              <li key={entry.id} className="flex items-start gap-3 px-4 py-2.5 text-xs">
                <Icon className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="text-foreground">{describeAudit(doc, entry)}</p>
                  <p className="text-muted-foreground">
                    {entry.actor}, {formatAbsoluteMYT(entry.at)}
                  </p>
                  {entry.bulkId && (
                    <button
                      type="button"
                      onClick={(event) => {
                        openerRef.current = event.currentTarget;
                        setBulkId(entry.bulkId!);
                      }}
                      className="rounded text-link outline-none hover:text-link-hover hover:underline focus-visible:ring-1 focus-visible:ring-primary"
                    >
                      Part of a bulk action
                    </button>
                  )}
                </div>
                <TagRelativeTime date={entry.at} />
              </li>
            );
          })}
        </ol>
      )}
      {filtered.length > shown && (
        <div className="border-t border-border p-2 text-center">
          <Button variant="ghost" size="sm" className="h-8 px-3 text-xs" onClick={() => setShown((count) => count + PAGE)}>
            Show more
          </Button>
        </div>
      )}

      <Dialog open={bulkId !== null} onOpenChange={(open) => !open && setBulkId(null)}>
        <TagDialogContent finalFocus={openerRef}>
          <DialogHeader>
            <DialogTitle>Bulk action</DialogTitle>
            <DialogDescription>One action applied to several assets.</DialogDescription>
          </DialogHeader>
          {bulk ? <BulkSummary bulk={bulk} showMeta /> : <p className="text-xs text-muted-foreground">This bulk action record is no longer available.</p>}
          <DialogFooter>
            <Button variant="outline" className="h-9 px-3.5 text-xs" onClick={() => setBulkId(null)}>
              Close
            </Button>
          </DialogFooter>
        </TagDialogContent>
      </Dialog>
    </section>
  );
}
