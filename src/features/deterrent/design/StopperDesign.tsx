import { useMemo, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { ModelCanvas, type ModelPart, type View } from './ModelCanvas';
import { STOPPER_CLOSED, stopperMeshes } from './models';
import { DesignCard, DesignHead, Fine, Legend, MissingFile, SliderField, SpecRows, useControlClass, Warning, ZoomControl } from './parts';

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
    <div className="flex max-w-6xl flex-col gap-4">
      <DesignHead label="Stopper · Test confirmed · Flat cable · Printed L-shaped brackets + bought rubber" title="Outward L-shaped stopper">
        <p>Print two L-shaped brackets with short outward-facing legs. Buy a 20 mm wide × 5 mm thick rubber sheet separately, cut two plain pads, and close the stopper around the flat cable with one cable tie.</p>
      </DesignHead>

      <section aria-label="Stopper model" className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-xs">
        <SliderField id="stopper-apart" label="Separate parts" value={apart} onChange={setApart} />
        <div className="print-hidden flex flex-wrap gap-x-5 gap-y-2 text-xs text-foreground">
          {LAYERS.map(({ id, label }) => (
            <label key={id} htmlFor={`stopper-${id}`} className="flex cursor-pointer items-center gap-2">
              <Checkbox id={`stopper-${id}`} checked={shown[id]} onCheckedChange={(checked) => setShown({ ...shown, [id]: checked === true })} />
              {label}
            </label>
          ))}
        </div>
        <div className="print-hidden flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={reset} className={control}><RotateCcw className="size-3.5" strokeWidth={1.5} />Reset view</Button>
          <span aria-hidden="true" className="h-5 w-px bg-border" />
          <Button type="button" variant="outline" size="sm" className={control} onClick={() => setView({ ...STOPPER_VIEW, yaw: -Math.PI / 2, pitch: 0 })}>End view</Button>
          <Button type="button" variant="outline" size="sm" className={control} onClick={() => { setView(STOPPER_VIEW); setApart(0); }}>Assembled</Button>
          <Button type="button" variant="outline" size="sm" className={control} onClick={() => { setView({ ...STOPPER_VIEW, yaw: -0.2, pitch: 0.35, zoom: 1.2 }); setApart(45); setShown({ halves: true, rubber: false, tie: false, cable: false }); }}>Inspect L-shaped parts</Button>
        </div>
        <div className="relative overflow-hidden rounded-lg border border-border bg-background">
          <ModelCanvas label="Stopper with two brackets, rubber pads, cable tie and flat cable" parts={parts} view={view} span={STOPPER_SPAN} onView={setView} onReset={reset} className="h-80 lg:h-[30rem]" />
          <div className="absolute bottom-3 right-3"><ZoomControl view={view} onView={setView} /></div>
        </div>
        <p className="text-xs text-foreground">Flat cable reference 5.2 × 2 mm · {apart > 0 ? 'parts separated' : 'assembled'} · bought rubber 20 × 20 × 5 mm per pad</p>
        <Legend items={[['violet', 'Printed half A'], ['blue', 'Printed half B'], ['light', 'Bought rubber pads'], ['amber', 'Tie reference']]} />
        <Fine>The rubber, flat cable and tie are shown for assembly only. They are excluded from every STL file. The viewer shows the rubber at its nominal 5 mm thickness; separation moves parts apart for inspection.</Fine>
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <DesignCard title="1 · Print the stopper">
          <p>Each L-shaped piece is 30 mm wide overall, including its rounded cable-tie collars. A small 1 mm high rim on the inside locates your rubber pad. The cable-tie ribs have an R1 mm semicircular bead cross-section: 1 mm high and 2 mm wide, with rounded free ends and blended corners. Clear space between the ribs remains 6 mm. The outward stop leg still projects 6 mm.</p>
          <div className="flex flex-wrap gap-2">{['Half A STL', 'Half B STL', 'Both halves STL', 'Print kit ZIP'].map((label) => <MissingFile key={label} label={label} />)}</div>
          <Fine>Millimetres, 100% scale. Print with the flat axial end on the bed; height 22 mm. Add slicer support under the outward stop leg. The paired file has an 8 mm gap.</Fine>
        </DesignCard>
        <DesignCard title="2 · Buy and cut the rubber">
          <p>Use your 20 mm wide × 5 mm thick sheet. Cut two 20 mm lengths from the strip to make two 20 × 20 × 5 mm pads.</p>
          <p>Keep the full 20 mm rubber width across the stopper. Cut each pad 20 mm long along the cable. Fit each pad inside its 20.4 × 20.4 mm locating collar, with 0.2 mm clearance at each edge. The stopper is 22 mm long to make room for the end rims.</p>
          <Fine>Rubber is a separately purchased material, not a printable part. The pads need no moulded ribs or custom channel.</Fine>
        </DesignCard>
      </div>

      <DesignCard title="Dimensions">
        <SpecRows rows={DIMENSIONS} />
        <Fine>Estimated solid rigid mass: ASA 5.43 g · PETG 6.45 g. Rubber and tie excluded.</Fine>
      </DesignCard>

      <DesignCard title="3 · Assemble">
        <ol className="list-decimal space-y-1.5 pl-5">{ASSEMBLE.map((step) => <li key={step}>{step}</li>)}</ol>
        <Warning>The cable shown is the project's provisional 5.2 × 2 mm flat reference. Measure your cable before printing. Rubber compression depends on tie tightening and needs a physical trial; these brackets have no rigid closing stops.</Warning>
        <Fine>The rounded collars guide the tie against sliding along the bars. The small inner rims locate the rubber pads. Check your actual tie band and head fit before tightening. Holding force, print strength and cable pressure are unverified. Solid mass excludes rubber and tie.</Fine>
      </DesignCard>
    </div>
  );
}
