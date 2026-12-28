import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Camera, ChevronRight, ClipboardCheck, Eye, Shield } from 'lucide-react';
import { fieldCan, type FieldPermission } from './access';
import { useHasCamera } from './media';
import { ListRow, RowList } from './parts';
import { FIELD_PATHS } from './paths';
import { useReportCamera } from './shell/reportCamera';

const ICON = 'size-5';
const GROUPS: ReadonlyArray<{ label: string; options: ReadonlyArray<{ to: string; title: string; detail: string; icon: ReactNode; needs: FieldPermission }> }> = [
  {
    label: 'Ask for',
    options: [
      { to: FIELD_PATHS.newRequest(), title: 'A roller', detail: 'Protect a cable near an event', icon: <Shield className={ICON} strokeWidth={1.5} />, needs: 'protection.request' },
      { to: FIELD_PATHS.newInspection(), title: 'An inspection', detail: 'A roller looks wrong', icon: <ClipboardCheck className={ICON} strokeWidth={1.5} />, needs: 'inspection.request' },
    ],
  },
  {
    label: 'Record',
    options: [{ to: FIELD_PATHS.newObservation(), title: 'Did a roller work?', detail: 'Animals still cross, or turned back', icon: <Eye className={ICON} strokeWidth={1.5} />, needs: 'observation.add' }],
  },
];

/** Everything a field person can send: a problem first, with the camera, then what they can ask for and record. Follows the role access of Field Team. */
export function CreateOptions() {
  const openCamera = useReportCamera();
  const camera = useHasCamera();
  return (
    <div className="space-y-6">
      {fieldCan('events.create') && (
        <Link to={FIELD_PATHS.newEvent()} onClick={openCamera} className="flex min-h-28 items-center gap-4 rounded-2xl bg-primary px-5 py-5 text-primary-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background">
          <Camera className="size-10 shrink-0" strokeWidth={1.5} />
          <span className="min-w-0 flex-1">
            <span className="type-20 block font-bold tracking-tight">Report a problem</span>
            <span className="type-16 block">{camera ? 'Animals, damage or theft. Opens the camera' : 'Animals, damage or theft'}</span>
          </span>
          <ChevronRight className="size-6 shrink-0" />
        </Link>
      )}
      {GROUPS.map((group) => {
        const options = group.options.filter((option) => fieldCan(option.needs));
        if (!options.length) return null;
        return (
          <section key={group.label} aria-label={group.label} className="space-y-2">
            <h2 className="text-sm font-semibold text-foreground">{group.label}</h2>
            <RowList label={group.label}>
              {options.map((option) => (
                <ListRow key={option.to} to={option.to} title={<span className="type-16 font-semibold">{option.title}</span>} detail={option.detail} icon={option.icon} />
              ))}
            </RowList>
          </section>
        );
      })}
    </div>
  );
}
