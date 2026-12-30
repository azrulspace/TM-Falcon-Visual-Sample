import { useMemo } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { BENTO_HEAD, BENTO_PANEL, BENTO_SHELL } from '@/components/common/Bento';
import { cn } from '@/lib/utils';
import { threatPath } from '@/features/threats/rules';
import { ThreatPageBar } from '@/features/threats/ThreatPageBar';
import { GUIDE_SECTIONS, InstallationGuide } from './design/InstallationGuide';
import { ModelCanvas } from './design/ModelCanvas';
import { ROLLER_SPAN, ROLLER_VIEW, RollerDesign, rollerParts } from './design/RollerDesign';
import { STOPPER_SPAN, STOPPER_VIEW, StopperDesign, stopperParts } from './design/StopperDesign';

const DESIGNS = [
  { id: 'roller', title: 'Roller', text: 'Goes around the cable and turns when an animal steps on it, which makes the cable hard to walk on.' },
  { id: 'stopper', title: 'Stopper', text: 'Grips the cable at both ends of a row of rollers, so the rollers cannot slide away.' },
  { id: 'guide', title: 'Installation guide', text: 'How to prepare, install and check a row of rollers, step by step.' },
] as const;

const HOME = threatPath('animal', 'deterrent', 'design');

/** Design references: one card per design, and the page of the one that is open. */
export function DesignReferencesPage({ reference, description }: { reference?: string; description: string }) {
  const open = DESIGNS.find((item) => item.id === reference);
  if (reference && !open) return <Navigate to={HOME} replace />;
  if (!open) return <DesignIndex description={description} />;
  return (
    <div className="flex flex-col gap-4">
      <nav aria-label="Design references" className="print-hidden flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <Link to={HOME} className="rounded transition-colors hover:text-foreground focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary">
            Design references
          </Link>
          <ChevronRight className="size-3 shrink-0" aria-hidden="true" />
          <span aria-current="page" className="font-semibold text-foreground">
            {open.title}
          </span>
        </span>
        <span className="flex items-center gap-1">
          {DESIGNS.filter((item) => item.id !== open.id).map((item) => (
            <Link key={item.id} to={`${HOME}/${item.id}`} className="flex h-8 items-center gap-1 rounded-md px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary">
              {item.title}
              <ChevronRight className="size-3.5" aria-hidden="true" />
            </Link>
          ))}
        </span>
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
    guide: (
      <span className="flex w-full flex-1 flex-col justify-center gap-3 p-5 text-xs">
        {GUIDE_SECTIONS.map(([id, label], index) => (
          <span key={id} className="flex items-center gap-3 text-foreground">
            <span aria-hidden="true" className="w-4 text-right font-mono tabular-nums text-muted-foreground">
              {index + 1}
            </span>
            {label}
          </span>
        ))}
      </span>
    ),
  };
  return (
    <div className="flex flex-col gap-4">
      <ThreatPageBar description={description} />
      <ul className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {DESIGNS.map((item) => (
          <li key={item.id}>
            <Link to={`${HOME}/${item.id}`} className={cn(BENTO_SHELL, 'group h-full transition-colors hover:border-border-strong focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary')}>
              <span className={BENTO_HEAD}>
                <span className="flex min-w-0 flex-col">
                  <span className="text-sm font-semibold text-foreground">{item.title}</span>
                  <span className="text-xs text-muted-foreground">{item.text}</span>
                </span>
                <ChevronRight aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
              </span>
              <span className={cn(BENTO_PANEL, 'min-h-48 items-center justify-center overflow-hidden')}>{picture[item.id]}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
