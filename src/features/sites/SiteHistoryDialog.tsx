import { ResponsiveDialogContent } from '@/components/common/ResponsiveDialogContent';
import { Button } from '@/components/ui/button';
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { formatAbsoluteMYT } from '@/lib/dateTime';
import { SITE_AUDIT_LABELS } from './rules';
import type { SiteAudit } from './types';

/** Read only audit trail of the register: who, when, what changed, before and after. */
export function SiteHistoryDialog({
  open,
  onOpenChange,
  title,
  entries,
  finalFocus,
  nameFor,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  entries: SiteAudit[];
  finalFocus?: React.RefObject<HTMLButtonElement | null>;
  /** Shows which site each entry belongs to, for the register wide list. */
  nameFor?: (siteId: string) => string;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <ResponsiveDialogContent finalFocus={finalFocus}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="text-xs">Newest first. These records cannot be changed.</DialogDescription>
        </DialogHeader>
        {entries.length === 0 ? (
          <p className="text-xs text-muted-foreground">No changes yet.</p>
        ) : (
          <ol className="max-h-96 space-y-2 overflow-auto text-xs">
            {entries.map((entry) => (
              <li key={entry.id} className="space-y-1.5 rounded-lg border border-border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-foreground">{SITE_AUDIT_LABELS[entry.action]}</span>
                  <span className="text-muted-foreground">{formatAbsoluteMYT(entry.at)}</span>
                </div>
                <p className="text-muted-foreground">
                  {nameFor && <>{nameFor(entry.siteId)}, </>}by {entry.actor}
                </p>
                <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
                  <dt className="text-muted-foreground">Before</dt>
                  <dd className="text-foreground">{entry.before ?? 'None'}</dd>
                  <dt className="text-muted-foreground">After</dt>
                  <dd className="text-foreground">{entry.after ?? 'None'}</dd>
                </dl>
              </li>
            ))}
          </ol>
        )}
        <DialogFooter>
          <Button variant="outline" className="h-9 px-3.5 text-xs" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </ResponsiveDialogContent>
    </Dialog>
  );
}
