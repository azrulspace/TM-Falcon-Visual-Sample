import { useMemo, useState } from 'react';
import { Boxes, Cable, Download, FileDown, Link2, Printer, Ruler, RotateCcw, Scale, Shield, StickyNote } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { TableCard } from '@/features/threats/tabs/TableCard';
import { TD } from '@/features/threats/tabs/table';
import { ModelCanvas, type ModelPart, type View } from './ModelCanvas';
import { join, place, type Mesh } from './mesh';
import { rollerMeshes } from './models';
import { downloadStl } from './stl';
import { DesignCard, DesignHead, DesignStage, Fine, KeyFigures, Legend, MissingFile, ModelFiles, SliderField, SpecRows, useControlClass, ZoomControl } from './parts';

export const ROLLER_VIEW: View = { yaw: -0.5, pitch: 0.42, zoom: 1, centre: [0, 0, 0] };
export const ROLLER_SPAN = [270, 170] as const;
const END_VIEW: View = { yaw: -Math.PI / 2, pitch: 0, zoom: 1.5, centre: [0, 0, 0] };
/** How far one half moves from the cable at 100 on the slider, in millimetres. */
const APART = 70;

const SIZE = [
  ['Body diameter', '60 mm'],
  ['Shell length', '200 mm'],
  ['Shell wall thickness', '1.6 mm nominal; end lands are locally thicker for the wide flat printing bases'],
  ['Module pitch', '202 mm, with a nominal 2 mm joint gap'],
  ['Tapered shoulders', '25 mm long at each end'],
  ['Seam clearance', '0.30 mm nominal'],
  ['Cable-tie version envelope', 'Approximately 63 × 63 × 200 mm, including rounded groove lips'],
  ['Screw version envelope', 'Approximately 60 × 60 × 200 mm'],
] as const;

const CABLE_FIT = [
  ['Minimum circular passage', '20 mm diameter'],
  ['Maximum wire / cable diameter', 'Less than 20 mm for a round cable. The opening is the nominal geometric limit; a cable of the same diameter has no nominal clearance. Allow space for free rotation and printing tolerances.'],
  ['Cable reference', '5.2 × 2.0 mm'],
  ['Cable fit example', 'An Ø18 mm round cable has 1 mm nominal radial clearance. For flat or oval cables, check the complete cross-section against the circular opening and verify the printed fit.'],
  ['End contact shape', 'B · 30 mm cylindrical contact band at each end (3–33 mm inward), curved around the wire; 3 mm radius outward flare and 3 mm rounded inner relief. Mouth Ø26 mm; minimum passage Ø20 mm. Both ends: flat base Ø40.0 mm, radial land 7.00 mm, straight 25 mm shoulders. Half A bed contact: 360.5 mm².'],
  ['Drainage holes', '18 holes total (9 per half), Ø3 mm; axial rows at 45, 112, 155 mm. Rows clear the tie-groove lips, midpoint support and hub connector; no holes pass through the support partition.'],
] as const;

const CLOSING = [
  ['Cable-tie closure', 'Two exterior circumferential grooves at 35, 165 mm from the first end. Each retains the original flat floor and 10 mm clear width, bounded by 2 mm wide, 1.5 mm high walls. Each wall has a smooth semicircular R1 mm crown above a 0.5 mm straight base. Original shell thickness is preserved. Two ties per module; provisional 4.8 mm tie width. Cable-tie mass is excluded.'],
  ['Female sockets and loose connector', 'Both halves have female sockets. One reusable double-ended key design fits all stations: 1.4 × 3 × 5.7 mm with chamfered ends, 0.2 mm side clearance and 0.35 mm tip clearance. Cable-tie closure uses four seam keys plus one hub key; screw closure uses one hub key. Keys locate the halves; ties or screws retain them. The hub socket remains 6 mm beyond the midpoint support. Tie coupon uses two keys; screw coupon uses none.'],
  ['Lock supports', '20 triangular gussets across 5 lock stations on both halves; two per socket, 4.35 mm wide, 45° slope. Braces connect to the shell; centre braces are longer. Socket pockets and key clearances are unchanged.'],
  ['Internal reinforcement', 'One midpoint X support with two perpendicular bars through the hub. Position: 100 mm from the first end. Each has four diagonal 3 mm spokes and two perpendicular 3 mm bars. Each bar has two half-arms that stop at the open centre wire hole. Support depth along the cable: 4 mm, including the ring, spokes and hub. Hub radial wall: 2 mm. Each centre wire hole: Ø20 mm, matching the minimum opening at both ends. Attached to the tapered ring (4 mm inward depth); ring inner diameter outside the spokes: 48.8 mm.'],
  ['End weight reduction', 'Hollow shoulders at both ends; 2 mm solid base, 2 mm guide backing, 1.6 mm radial outer skin and 4 ribs per end, 3 mm wide. Pockets open into the main cavity. Wide footprint retained; print stability, supports and stiffness require slicer/physical verification.'],
] as const;

const MASS = [
  ['Cable ties / ASA', '95.78 g', '1436.7 g', '1915.6 g'],
  ['Cable ties / PETG', '113.68 g', '1705.2 g', '2273.6 g'],
  ['Screw / ASA', '99.36 g', '1490.4 g', '1987.2 g'],
  ['Screw / PETG', '116.81 g', '1752.2 g', '2336.2 g'],
];

/** The roller parts with the halves a distance apart. */
export function rollerParts(apart: number, halfOnly = false): ModelPart[] {
  const meshes = rollerMeshes();
  const lower: ModelPart[] = [
    { mesh: meshes.halfB, material: 'blue', move: [0, -apart, 0] },
    { mesh: meshes.holesB, material: 'hole', move: [0, -apart, 0] },
  ];
  if (halfOnly) return lower;
  return [
    ...lower,
    { mesh: meshes.halfA, material: 'violet', move: [0, apart, 0] },
    { mesh: meshes.holesA, material: 'hole', move: [0, apart, 0] },
    { mesh: meshes.keys, material: 'amber' },
    { mesh: meshes.cable, material: 'amber' },
  ];
}

const KEY_FIGURES = [
  ['Body', 'Ø60 mm'],
  ['Length', '200 mm'],
  ['Cable opening', 'Ø20 mm'],
  ['Wall', '1.6 mm'],
  ['Mass, ASA', '95.78 g'],
  ['Pitch', '202 mm'],
] as const;

/** Both halves and the loose keys, laid beside each other with a gap so no part touches another. */
function wholeRoller(): Mesh {
  const { halfA, halfB, keys } = rollerMeshes();
  return join(place(halfA, [0, 40, 0]), place(halfB, [0, -40, 0]), place(keys, [0, 0, 80]));
}

const FILES = [
  { label: 'Complete roller', detail: 'Both halves and five keys', name: 'falcon-roller-complete', mesh: wholeRoller },
  { label: 'Half A', detail: 'Upper half of the shell', name: 'falcon-roller-half-a', mesh: () => rollerMeshes().halfA },
  { label: 'Half B', detail: 'Lower half of the shell', name: 'falcon-roller-half-b', mesh: () => rollerMeshes().halfB },
  { label: 'Connector keys', detail: 'Five loose keys', name: 'falcon-roller-keys', mesh: () => rollerMeshes().keys },
] as const;

/** Design reference of the roller: model, geometry, print files and mass. Text as agreed on staging. */
export function RollerDesign() {
  const control = useControlClass();
  const [view, setView] = useState(ROLLER_VIEW);
  const [apart, setApart] = useState(57);
  const [halfOnly, setHalfOnly] = useState(false);
  const parts = useMemo(() => rollerParts((apart / 100) * APART, halfOnly), [apart, halfOnly]);
  const show = (next: View, nextApart: number, half = false) => {
    setView(next);
    setApart(nextApart);
    setHalfOnly(half);
  };
  const reset = () => show(ROLLER_VIEW, 57);
  const presets: Array<[string, () => void]> = [
    ['End view', () => show(END_VIEW, 0)],
    ['Inspect end surface', () => show({ yaw: -1.15, pitch: 0.2, zoom: 2.6, centre: [100, 0, 0] }, 0)],
    ['Inspect locks', () => show({ yaw: -0.35, pitch: 0.75, zoom: 3.2, centre: [-61, -14, 0] }, 20, true)],
    ['Inspect ribs', () => show({ yaw: -0.45, pitch: 0.95, zoom: 1.4, centre: [0, -15, 0] }, 0, true)],
  ];

  return (
    <div className="flex flex-col gap-4">
      <DesignHead
        title="Roller"
        badge="Confirmed"
        actions={
          <>
            <Button type="button" variant="outline" size="sm" onClick={() => window.print()} className={control}><FileDown className="size-3.5" strokeWidth={1.5} />Export PDF</Button>
            <Button type="button" size="sm" onClick={() => downloadStl(wholeRoller(), 'falcon-roller-complete')} className={control}><Download className="size-3.5" strokeWidth={1.5} />Download CAD file</Button>
          </>
        }
      >
        Two printed halves close around an installed cable. Loose keys line them up and two cable ties hold them together.
      </DesignHead>

      <DesignStage
        label="Roller model"
        controls={
          <div className="print-hidden flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={reset} className={control}><RotateCcw className="size-3.5" strokeWidth={1.5} />Reset view</Button>
          <span aria-hidden="true" className="h-5 w-px bg-border" />
          {presets.map(([label, apply]) => <Button key={label} type="button" variant="outline" size="sm" onClick={apply} className={control}>{label}</Button>)}
            <div className="ml-auto w-64"><SliderField id="roller-apart" label="Separate halves" value={apart} onChange={setApart} /></div>
          </div>
        }
        model={
          <div className="relative flex-1 overflow-hidden rounded-lg border border-border bg-background">
            <ModelCanvas label="Roller with two printed halves, loose connectors and the cable" parts={parts} view={view} span={ROLLER_SPAN} onView={setView} onReset={reset} className="h-80 lg:h-[28rem]" />
            <div className="absolute bottom-3 right-3"><ZoomControl view={view} onView={setView} /></div>
          </div>
        }
        footer={
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Legend items={[['violet', 'Half A'], ['blue', 'Half B'], ['amber', 'Loose keys and cable line']]} />
            <Fine>Drag to turn. Ties and screws are not drawn.</Fine>
          </div>
        }
        aside={
          <>
            <DesignCard title="Key figures" icon={Ruler}><KeyFigures items={KEY_FIGURES} /></DesignCard>
            <DesignCard title="CAD files" icon={Download} description="Opens in any CAD tool or slicer." className="flex-1"><ModelFiles files={FILES} /></DesignCard>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <DesignCard title="Size" icon={Ruler} description="Nominal, in millimetres, from the model."><SpecRows rows={SIZE} /></DesignCard>
        <DesignCard title="Cable fit" icon={Cable} description="Which cable passes through, and how water leaves."><SpecRows rows={CABLE_FIT} /></DesignCard>
      </div>
      <DesignCard title="Closing and strength" icon={Shield} description="How the halves lock together and what keeps the shell stiff.">
        <SpecRows rows={CLOSING} />
      </DesignCard>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <DesignCard title="Close with cable ties" icon={Link2} description="The version in use. Four seam keys and one hub key.">
          <p>Two cable ties wrap around the complete shell in the original flat-bottomed grooves, retaining 10 mm clear width and 2 mm wide, 1.5 mm high walls. Only the wall edges are smoothed into semicircular R1 mm crowns. Insert four seam keys and one hub key into the female sockets, close the halves, then tighten one tie per channel. Test the fit coupon with its two loose keys first.</p>
        </DesignCard>
        <DesignCard title="Close with screws" icon={Boxes} description="Four M3 screws and nuts, one hub key.">
          <p>Two M3 fastener positions on each seam: four screws and nuts per capsule. Head access holes and hex nut recesses open from the outside; hardware joins the halves rather than gripping the cable.</p>
        </DesignCard>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <DesignCard title="Print it" icon={Printer} description="Flat end down.">
          <p>Full shell halves stand upright with their wide planar annular end lands on the floor (Z=0) at either end. Fit coupons include the supported seam sockets for the cable-tie closure and stand on their cut ends; the centre lock is omitted from coupons. Paired halves have an 8 mm gap. The loose keys lie on a broad flat face. Complete layouts include all required keys with 8 mm gaps. The wide footprint is retained while hollow shoulders and a 2 mm base reduce material. Check upright stability, brim and support needs in your slicer; physical print stability remains untested.</p>
          <div className="mt-auto flex flex-wrap gap-2">{['Final print files', 'Fit test pieces'].map((label) => <MissingFile key={label} label={label} />)}</div>
        </DesignCard>
        <DesignCard title="Mass" icon={Scale} description="Printed parts with all loose keys.">
          <div className="overflow-hidden rounded-lg border border-border">
            <TableCard framed={false} label="Roller mass" minWidth="min-w-[560px]" heads={[{ label: 'Version / material' }, { label: 'One module', align: 'right' }, { label: '15 modules ≈ 3.03 m', align: 'right' }, { label: '20 modules ≈ 4.04 m', align: 'right' }]}>
            {MASS.map(([name, ...values]) => (
              <tr key={name}>
                <td className={TD}>{name}</td>
                {values.map((value) => <td key={value} className={`${TD} text-right font-mono tabular-nums`}>{value}</td>)}
              </tr>
            ))}
          </TableCard>
          </div>
          <Fine>Printed mass includes all loose connectors. Cable-tie totals exclude tie hardware. Screw totals include a provisional 6 g of hardware per module. All totals exclude end stops.</Fine>
          <Fine>Density assumptions: ASA 1.07 g/cm³; PETG 1.27 g/cm³. Estimates use mesh volume, not a slicer or scale. The screw allowance is a provisional 6 g per capsule. Axial end stops are still needed and are not supplied in this prototype.</Fine>
        </DesignCard>
      </div>

      <DesignCard title="Design notes" icon={StickyNote} description="Background for engineers. What is still not proven is stated here.">
        <div className="grid grid-cols-1 gap-x-8 gap-y-3 text-xs text-muted-foreground lg:grid-cols-2">
          <p>Triangular gussets sit above and below every female socket on both halves. The braces connect the locks back to the shell to reduce cantilever bending; the centre lock uses longer braces. Socket openings and the shared loose key retain their existing dimensions.</p>
          <p>Two longitudinal halves fit around an installed cable. One loose double-ended connector design fits both halves: print five keys for cable-tie closure or one for screw closure. The tie grooves have a flat floor; their wall edges are rounded into smooth semicircular crowns.</p>
          <p>Both ends have a wide flat printing footprint. The solid base is 2 mm deep; hollow shoulders retain the outer skin, inner-guide backing and four diagonal ribs per end. This configuration uses end design B: the 30 mm contact band with R3 inner transitions.</p>
          <p>The design supports nominal walls from 0.8 to 2.0 mm; this configuration uses 1.6 mm. Resistance to macaque biting, squeezing and pulling remains unverified.</p>
          <p>Compare the reinforced capsule at 2.0 mm wall with the 1.6 mm default. The midpoint X support has two perpendicular bars through the hub, with half-arms that preserve the central wire opening. Use two independent outdoor UV-rated ties seated in the exterior grooves. ASA is a candidate for outdoor printing; print quality and layer adhesion still affect strength. Maintain free rotation after fastening.</p>
          <p>Print the closure coupon first, then compare complete capsules from earlier and current designs under equal squeeze and pull loads. The coupon cannot verify full-shell crushing resistance. Monkey resistance remains unverified.</p>
          <p>The 20 mm opening sets the minimum passage at both ends and the midpoint X support centre hole. The mouth is wider than the minimum passage. Design B has a 30 mm straight band following the wire circumference at each end, with a 3 mm radius outward flare and a 3 mm radius inner relief curving away from the wire. These transitions sit outside the 30 mm straight band. A wider band may spread local pressure; total load, jacket wear and actual contact depend on cable shape, clearance, tilt and print finish.</p>
          <p>The seam allows water to escape. Optional holes provide additional outlets around the rotating shell. Drainage depends on orientation and clear holes; verify using a water test. Holes can reduce local shell strength. The short coupon tests the closure only and does not contain the end openings; use a printed full shell to check cable clearance and free rotation.</p>
          <p>Print the short coupon first. Tie fit, groove retention, screw seating, shell crushing, rotation, jacket abrasion and outdoor durability are unverified. This is an R&amp;D fit prototype, not a validated field installation.</p>
        </div>
      </DesignCard>
    </div>
  );
}
