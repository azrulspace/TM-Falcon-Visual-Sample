import { useMemo } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { ChevronRight, FileText } from 'lucide-react';
import { threatPath } from '@/features/threats/rules';
import { ThreatPageBar } from '@/features/threats/ThreatPageBar';
import { InstallationGuide } from './design/InstallationGuide';
import { ModelCanvas } from './design/ModelCanvas';
import { ROLLER_SPAN, ROLLER_VIEW, RollerDesign, rollerParts } from './design/RollerDesign';
import { STOPPER_SPAN, STOPPER_VIEW, StopperDesign, stopperParts } from './design/StopperDesign';

const DESIGNS = [
  { id: 'roller', title: 'Roller', text: 'Two printed halves around the cable, joined by loose keys and held by two cable ties.' },
  { id: 'stopper', title: 'Stopper', text: 'Two printed L-shaped brackets with bought rubber pads, held by a cable tie.' },
  { id: 'guide', title: 'Installation guide', text: 'Step-by-step installation for the roller and stopper.' },
] as const;

const HOME = threatPath('animal', 'deterrent', 'design');

/** Design references: one card per design, and the page of the one that is open. */
export function DesignReferencesPage({ reference, description }: { reference?: string; description: string }) {
  const open = DESIGNS.find((item) => item.id === reference);
  if (reference && !open) return <Navigate to={HOME} replace />;
  if (!open) return <DesignIndex description={description} />;
  return (
    <div className="flex flex-col gap-4">
      <nav aria-label="Design references" className="print-hidden flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <Link to={HOME} className="rounded transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary">Design references</Link>
        <ChevronRight className="size-3 shrink-0" aria-hidden="true" />
        <span aria-current="page" className="font-semibold text-foreground">{open.title}</span>
      </nav>
      {open.id === 'roller' ? <RollerDesign /> : open.id === 'stopper' ? <StopperDesign /> : <InstallationGuide />}
    </div>
  );
}

function DesignIndex({ description }: { description: string }) {
  const roller = useMemo(() => rollerParts(34), []);
  const stopper = useMemo(() => stopperParts(14, { halves: true, rubber: true, tie: true, cable: true }), []);
  const picture = {
    roller: <ModelCanvas label="Roller model" parts={roller} view={ROLLER_VIEW} span={ROLLER_SPAN} className="h-full" />,
    stopper: <ModelCanvas label="Stopper model" parts={stopper} view={STOPPER_VIEW} span={STOPPER_SPAN} className="h-full" />,
    guide: <FileText className="size-10 text-muted-foreground" strokeWidth={1.25} aria-hidden="true" />,
  };
  return (
    <div className="flex flex-col gap-4">
      <ThreatPageBar description={description} />
      <ul className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {DESIGNS.map((item) => (
          <li key={item.id}>
            <Link to={`${HOME}/${item.id}`} className="flex h-full flex-col overflow-hidden rounded-xl border border-border bg-card shadow-xs transition-colors hover:border-border-strong focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary">
              <span className="flex h-44 items-center justify-center border-b border-border bg-background">{picture[item.id]}</span>
              <span className="flex flex-col gap-1 p-4">
                <span className="text-sm font-semibold text-foreground">{item.title}</span>
                <span className="text-xs text-muted-foreground">{item.text}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
