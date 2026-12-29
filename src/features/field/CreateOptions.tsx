import type { ReactNode } from 'react';
import { ClipboardCheck, ClipboardList, Eye, Shield, TriangleAlert } from 'lucide-react';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import { fieldCan, type FieldPermission } from './access';
import { ListRow, RowList } from './parts';
import { FIELD_PATHS } from './paths';

const ICON = 'size-5';
const GROUPS: ReadonlyArray<{ label: string; options: ReadonlyArray<{ to: string; title: string; detail: string; icon: ReactNode; needs: FieldPermission; main?: boolean }> }> = [
  {
    label: 'Report',
    options: [{ to: FIELD_PATHS.newEvent(), title: 'Report an event', detail: 'Damage, animals or anything unusual', icon: <TriangleAlert className={ICON} strokeWidth={1.5} />, needs: 'events.create', main: true }],
  },
  {
    label: 'Request',
    options: [
      { to: FIELD_PATHS.newRequest(), title: 'Request a roller', detail: 'Protect a cable near an event', icon: <Shield className={ICON} strokeWidth={1.5} />, needs: 'protection.request' },
      { to: FIELD_PATHS.newInspection(), title: 'Request an inspection', detail: 'Ask to check a roller', icon: <ClipboardCheck className={ICON} strokeWidth={1.5} />, needs: 'inspection.request' },
    ],
  },
  {
    label: 'Record',
    options: [
      { to: FIELD_PATHS.newObservation(), title: 'Record an observation', detail: 'Did animals still cross at a roller?', icon: <Eye className={ICON} strokeWidth={1.5} />, needs: 'observation.add' },
      { to: FIELD_PATHS.finishedWork, title: 'Record finished work', detail: 'An installation or inspection of your team', icon: <ClipboardList className={ICON} strokeWidth={1.5} />, needs: 'protection.record' },
    ],
  },
];

/** Everything a field person can send, grouped by what they want to do. Follows the role access of Field Team. */
export function CreateOptions({ onChoose }: { onChoose?: () => void }) {
  return (
    <div className="space-y-4" onClick={onChoose && ((event) => (event.target as HTMLElement).closest('a') && onChoose())}>
      {GROUPS.map((group) => {
        const options = group.options.filter((option) => fieldCan(option.needs));
        if (!options.length) return null;
        return (
          <section key={group.label} aria-label={group.label} className="space-y-2">
            <h2 className="text-xs font-medium text-muted-foreground">{group.label}</h2>
            <RowList label={group.label}>
              {options.map((option) => (
                <ListRow key={option.to} to={option.to} title={<span className="font-semibold">{option.title}</span>} detail={option.detail} icon={option.icon} iconClass={cn(option.main && 'border-primary bg-primary text-primary-foreground')} />
              ))}
            </RowList>
          </section>
        );
      })}
    </div>
  );
}

/** The menu of the + button: a sheet from the bottom, close to the thumb. */
export function CreateSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="mx-auto max-h-[90dvh] w-full max-w-[480px] overflow-y-auto rounded-t-xl px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-5">
        <SheetTitle className="type-18 pr-10 font-semibold text-foreground">What do you want to do?</SheetTitle>
        <SheetDescription className="sr-only">Report an event, request a roller or an inspection, or record work.</SheetDescription>
        <div className="mt-4">
          <CreateOptions onChoose={() => onOpenChange(false)} />
        </div>
      </SheetContent>
    </Sheet>
  );
}
