import { useMemo, useState } from 'react';
import { Download, FileDown, Printer, RotateCcw, Ruler, Scissors, Wrench } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { ModelCanvas, type ModelPart, type View } from './ModelCanvas';
import { join, place, type Mesh } from './mesh';
import { STOPPER_CLOSED, stopperMeshes } from './models';
import { DesignCard, DesignHead, DesignStage, Fine, KeyFigures, Legend, MissingFile, ModelFiles, SliderField, SpecRows, useControlClass, Warning, ZoomControl } from './parts';
import { downloadStl } from './stl';

export const STOPPER_VIEW: View = { yaw: -0.55, pitch: 0.5, zoom: 1, centre: [0, 0, 0] };
export const STOPPER_SPAN = [95, 62] as const;
/** How far one bracket moves from the cable at 100 on the slider, in millimetres. */
const APART = 45;

const DIMENSIONS = [
  ['Printed parts', '2 outward L-shaped brackets'],
  ['Overall width', '30 mm including cable-tie collars'],
  ['Main bar', '22 mm long × 28 mm wide × 3 mm thick'],
  ['Outward leg', '6 mm outward projection; 3 mm thick × 28 mm wide'],
  ['Each part envelope', '22 × 30 × 10 mm including rubber rim'],
  ['Rubber pads', '2 bought pads, each 20 × 20 × 5 mm'],
  ['Rubber locating collar', '1 mm high rim around a 20.4 × 20.4 mm pocket; 0.2 mm clearance per edge'],
  ['Rim walls', '1 mm at sides; 0.8 mm at ends'],
  ['Cable reference', 'Flat 5.2 × 2 mm; provisional'],
  ['Half-round tie ribs', 'R1 mm half-round profile; 1 mm high × 2 mm wide; R1 rounded free ends and blended corners'],
  ['Tie channel', '6 mm clear width between rounded collars; 4.8 mm reference tie'],
  ['Rubber compression', '5 mm pad stands 4 mm above rim; establish tightening on a sample'],
  ['Print orientation', 'Flat axial end down; 22 mm high. Add slicer support under outward stop leg'],
  ['Checks', 'Watertight rigid parts; pad/cable/tie clearance and both collar types checked'],
] as const;

const ASSEMBLE = [
  'Fit one rubber pad inside each small inner collar.',
  'Place the flat cable between the pads and face both outward legs toward the roller.',
  'Align the halves. Seat one cable tie between the two rounded collars and tighten gradually on a sample.',
  'Check cable grip, pad movement and free roller rotation before use.',
];

const LAYERS = [
  { id: 'halves', label: 'Printed halves' },
  { id: 'rubber', label: 'Bought rubber' },
  { id: 'tie', label: 'Tie reference' },
  { id: 'cable', label: 'Flat cable reference' },
] as const;
type Layer = (typeof LAYERS)[number]['id'];

/** The stopper parts with the brackets a distance apart. The tie stretches round them. */
export function stopperParts(apart: number, shown: Record<Layer, boolean>): ModelPart[] {
  const meshes = stopperMeshes();
  const bracket = STOPPER_CLOSED.bracket + apart;
  const pad = STOPPER_CLOSED.pad + apart * 0.5;
  return [
    ...(shown.halves ? ([{ mesh: meshes.bracketA, material: 'violet', move: [0, 0, bracket] }, { mesh: meshes.bracketB, material: 'blue', move: [0, 0, -bracket] }] satisfies ModelPart[]) : []),
    ...(shown.rubber ? ([{ mesh: meshes.pad, material: 'light', move: [0, 0, pad] }, { mesh: meshes.pad, material: 'light', move: [0, 0, -pad] }] satisfies ModelPart[]) : []),
    ...(shown.tie ? ([{ mesh: meshes.tie, material: 'amber', stretch: [1, 1, 2 * bracket + 5] }] satisfies ModelPart[]) : []),
    ...(shown.cable ? ([{ mesh: meshes.cable, material: 'slate' }] satisfies ModelPart[]) : []),
  ];
}

const KEY_FIGURES = [
  ['Length', '22 mm'],
  ['Width', '30 mm'],
  ['Stop leg', '6 mm out'],
  ['Cable', '5.2 × 2 mm flat'],
  ['Rubber pads', '2 × 5 mm thick'],
  ['Mass, ASA', '5.43 g'],
] as const;

/** Both brackets with a gap between them. */
function bothBrackets(): Mesh {
  const { bracketA, bracketB } = stopperMeshes();
  return join(place(bracketA, [0, 0, 15]), place(bracketB, [0, 0, -15]));
}

const FILES = [
  { label: 'Both brackets', detail: 'One stopper', name: 'falcon-stopper-complete', mesh: bothBrackets },
  { label: 'Bracket A', detail: 'Upper bracket', name: 'falcon-stopper-bracket-a', mesh: () => stopperMeshes().bracketA },
  { label: 'Bracket B', detail: 'Lower bracket', name: 'falcon-stopper-bracket-b', mesh: () => stopperMeshes().bracketB },
] as const;

/** Design reference of the stopper: model, print files, rubber, dimensions and assembly. Text as agreed on staging. */
export function StopperDesign() {
  const control = useControlClass();
  const [view, setView] = useState(STOPPER_VIEW);
  const [apart, setApart] = useState(32);
  const [shown, setShown] = useState<Record<Layer, boolean>>({ halves: true, rubber: true, tie: true, cable: true });
  const parts = useMemo(() => stopperParts((apart / 100) * APART, shown), [apart, shown]);
  const reset = () => {
    setView(STOPPER_VIEW);
    setApart(32);
    setShown({ halves: true, rubber: true, tie: true, cable: true });
  };

  return (
    <div className="flex flex-col gap-4">
      <DesignHead
        title="Stopper"
        badge="Test confirmed"
        actions={
          <>
            <Button type="button" variant="outline" size="sm" onClick={() => window.print()} className={control}><FileDown className="size-3.5" strokeWidth={1.5} />Export PDF</Button>
            <Button type="button" size="sm" onClick={() => downloadStl(bothBrackets(), 'falcon-stopper-complete')} className={control}><Download className="size-3.5" strokeWidth={1.5} />Download CAD file</Button>
          </>
        }
      >
        Two printed L-shaped brackets with bought rubber pads grip the flat cable at each end of a row, so the rollers cannot slide away.
      </DesignHead>

      <DesignStage
        label="Stopper model"
        controls={
          <>
            <div className="print-hidden flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={reset} className={control}><RotateCcw className="size-3.5" strokeWidth={1.5} />Reset view</Button>
          <span aria-hidden="true" className="h-5 w-px bg-border" />
          <Button type="button" variant="outline" size="sm" className={control} onClick={() => setView({ ...STOPPER_VIEW, yaw: -Math.PI / 2, pitch: 0 })}>End view</Button>
          <Button type="button" variant="outline" size="sm" className={control} onClick={() => { setView(STOPPER_VIEW); setApart(0); }}>Assembled</Button>
          <Button type="button" variant="outline" size="sm" className={control} onClick={() => { setView({ ...STOPPER_VIEW, yaw: -0.2, pitch: 0.35, zoom: 1.2 }); setApart(45); setShown({ halves: true, rubber: false, tie: false, cable: false }); }}>Inspect L-shaped parts</Button>
              <div className="ml-auto w-64"><SliderField id="stopper-apart" label="Separate parts" value={apart} onChange={setApart} /></div>
            </div>
        <div className="print-hidden flex flex-wrap gap-x-5 gap-y-2 text-xs text-foreground">
          {LAYERS.map(({ id, label }) => (
            <label key={id} htmlFor={`stopper-${id}`} className="flex cursor-pointer items-center gap-2">
              <Checkbox id={`stopper-${id}`} checked={shown[id]} onCheckedChange={(checked) => setShown({ ...shown, [id]: checked === true })} />
              {label}
            </label>
          ))}
        </div>
          </>
        }
        model={
          <div className="relative flex-1 overflow-hidden rounded-lg border border-border bg-background">
            <ModelCanvas label="Stopper with two brackets, rubber pads, cable tie and flat cable" parts={parts} view={view} span={STOPPER_SPAN} onView={setView} onReset={reset} className="h-80 lg:h-[28rem]" />
            <div className="absolute bottom-3 right-3"><ZoomControl view={view} onView={setView} /></div>
          </div>
        }
        footer={
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Legend items={[['violet', 'Bracket A'], ['blue', 'Bracket B'], ['light', 'Rubber pads'], ['amber', 'Cable tie']]} />
            <Fine>Drag to turn. Only the brackets are in the CAD files.</Fine>
          </div>
        }
        aside={
          <>
            <DesignCard title="Key figures" icon={Ruler}><KeyFigures items={KEY_FIGURES} /></DesignCard>
            <DesignCard title="CAD files" icon={Download} description="Opens in any CAD tool or slicer." className="flex-1"><ModelFiles files={FILES} /></DesignCard>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <DesignCard title="1. Print the brackets" icon={Printer}>
          <p>Each L-shaped piece is 30 mm wide overall, including its rounded cable-tie collars. A small 1 mm high rim on the inside locates your rubber pad. The cable-tie ribs have an R1 mm semicircular bead cross-section: 1 mm high and 2 mm wide, with rounded free ends and blended corners. Clear space between the ribs remains 6 mm. The outward stop leg still projects 6 mm.</p>
          <div className="flex flex-wrap gap-2"><MissingFile label="Final print files" /></div>
          <Fine>Millimetres, 100% scale. Print with the flat axial end on the bed; height 22 mm. Add slicer support under the outward stop leg. The paired file has an 8 mm gap.</Fine>
        </DesignCard>
        <DesignCard title="2. Buy and cut the rubber" icon={Scissors}>
          <p>Use your 20 mm wide × 5 mm thick sheet. Cut two 20 mm lengths from the strip to make two 20 × 20 × 5 mm pads.</p>
          <p>Keep the full 20 mm rubber width across the stopper. Cut each pad 20 mm long along the cable. Fit each pad inside its 20.4 × 20.4 mm locating collar, with 0.2 mm clearance at each edge. The stopper is 22 mm long to make room for the end rims.</p>
          <Fine>Rubber is a separately purchased material, not a printable part. The pads need no moulded ribs or custom channel.</Fine>
        </DesignCard>
        <DesignCard title="3. Assemble" icon={Wrench}>
        <ol className="list-decimal space-y-1.5 pl-5">{ASSEMBLE.map((step) => <li key={step}>{step}</li>)}</ol>
        
      </DesignCard>
      </div>
      <Warning>The cable shown is the project's provisional 5.2 × 2 mm flat reference. Measure your cable before printing. Rubber compression depends on tie tightening and needs a physical trial; these brackets have no rigid closing stops.</Warning>

      <DesignCard title="Dimensions" icon={Ruler}>
        <SpecRows rows={DIMENSIONS} />
        <Fine>Estimated solid rigid mass: ASA 5.43 g · PETG 6.45 g. Rubber and tie excluded.</Fine>
        <Fine>The rounded collars guide the tie against sliding along the bars. The small inner rims locate the rubber pads. Check your actual tie band and head fit before tightening. Holding force, print strength and cable pressure are unverified. Solid mass excludes rubber and tie.</Fine>
      </DesignCard>
    </div>
  );
}
