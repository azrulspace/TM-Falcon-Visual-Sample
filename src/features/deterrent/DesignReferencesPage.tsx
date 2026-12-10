import { Box, FileText, Ruler } from 'lucide-react';
import { ThreatPageBar } from '@/features/threats/ThreatPageBar';
import { DESIGN_REFERENCES } from './config';

const ICONS = { drawing: Ruler, model: Box, guide: FileText };

/** Roller design and 3D design references. No file is uploaded yet, so each card says so. */
export function DesignReferencesPage({ description }: { description: string }) {
  return (
    <div className="flex flex-col gap-4">
      <ThreatPageBar description={description} meta="Files appear here once the design team shares them." />
      <ul className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {DESIGN_REFERENCES.map((item) => {
          const Icon = ICONS[item.id];
          return (
            <li key={item.id} className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-xs">
              <div className="flex h-32 items-center justify-center rounded-lg border border-dashed border-border bg-muted">
                <Icon className="size-5 text-muted-foreground" strokeWidth={1.5} />
              </div>
              <div className="flex flex-col gap-1">
                <h2 className="text-sm font-semibold text-foreground">{item.title}</h2>
                <p className="text-xs text-muted-foreground">{item.description}</p>
              </div>
              <span className="w-fit rounded-md border border-border bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">Not available yet</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
