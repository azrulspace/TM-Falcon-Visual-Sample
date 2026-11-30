import { useState } from 'react';
import { History, Pencil, Plus, RotateCcw, Trash2, Upload, type LucideIcon } from 'lucide-react';
import { TableEmpty } from '@/components/common/TableParts';
import { Button } from '@/components/ui/button';
import { formatEventDate } from '@/lib/dateTime';
import { useAssetAudit } from './hooks';
import { auditChanges, auditTitle } from './rules';
import type { AssetAudit } from './types';

const ICONS: Record<AssetAudit['action'], LucideIcon> = {
  created: Plus,
  updated: Pencil,
  state_changed: Pencil,
  moved: Pencil,
  deleted: Trash2,
  restored: RotateCcw,
  imported: Upload,
};

/** Everything that happened to one record, newest first, with who and when. */
export function RecordTimeline({ entityId }: { entityId: string }) {
  const entries = useAssetAudit(entityId);
  const [shown, setShown] = useState(20);
  if (!entries.length) {
    return (
      <div className="rounded-xl border border-border bg-card">
        <TableEmpty icon={<History className="size-5" />} title="No activity yet." />
      </div>
    );
  }
  return (
    <section aria-label="Timeline" className="rounded-xl border border-border bg-card p-4 shadow-xs">
      <ol className="space-y-4 text-xs">
        {entries.slice(0, shown).map((entry) => {
          const Icon = ICONS[entry.action];
          return (
            <li key={entry.id} className="flex items-start gap-3">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                <Icon className="size-3.5" aria-hidden="true" />
              </span>
              <div className="min-w-0 space-y-1">
                <p className="font-semibold text-foreground">{auditTitle(entry)}</p>
                {auditChanges(entry).map((change) => (
                  <p key={change.field} className="break-words text-foreground">
                    {change.field}: <span className="text-muted-foreground">{change.before}</span> to {change.after}
                  </p>
                ))}
                <p className="text-muted-foreground">
                  {entry.actor}, {formatEventDate(entry.at)}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
      {entries.length > shown && (
        <Button variant="outline" size="sm" className="mt-4 h-8 px-3 text-xs" onClick={() => setShown((count) => count + 20)}>
          Show more
        </Button>
      )}
    </section>
  );
}
