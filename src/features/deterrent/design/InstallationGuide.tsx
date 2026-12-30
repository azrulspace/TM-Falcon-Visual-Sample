import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Boxes, Download, FileDown, ListChecks, PackageCheck, Play, ShieldCheck, Wrench } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { TableCard } from '@/features/threats/tabs/TableCard';
import { cn } from '@/lib/utils';
import { AssemblyAnimation } from './AssemblyAnimation';
import { BEFORE, FINAL_CHECKS, KIT, ROLLER_STEPS, SITE_PREPARATION, STEPS, STOPPER_STEPS, TOOLS } from './guideContent';
import { ModelCanvas, type ModelPart, type View } from './ModelCanvas';
import { poleMesh, rollerMeshes, sceneMeshes, STOPPER_CLOSED, stopperMeshes } from './models';
import { DesignCard, DesignHead, Fine, useControlClass, Warning, ZoomControl } from './parts';
import { toView } from './mesh';
import { ROLLER_VIEW } from './RollerDesign';
import { STOPPER_VIEW } from './StopperDesign';

/** The parts of the guide, in order. */
export const GUIDE_SECTIONS = [
  ['layout', 'Layout'],
  ['assembly', 'Assembly'],
  ['parts', 'Parts list'],
  ['preparation', 'Preparation'],
  ['steps', 'Installation steps'],
  ['checks', 'Final checks'],
] as const;

const LINK = 'rounded text-link hover:underline focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary';

/** Position from 0 to 1 of a movement that runs between two steps. */
const between = (position: number, from: number, to: number) => Math.min(1, Math.max(0, (position - from) / (to - from)));

function rollerAssembly(position: number): ModelPart[] {
  const meshes = rollerMeshes();
  const keys = between(position, 0, 1);
  const close = between(position, 1, 2);
  const ties = between(position, 2, 3);
  const tight = between(position, 3, 4);
  const spin = between(position, 4, 5) * 2 * Math.PI;
  const upper = 55 * (1 - close);
  const lower = -55 * (1 - keys);
  const band = 1.5 - 0.42 * ties - 0.08 * tight;
  return [
    { mesh: meshes.halfA, material: 'violet', move: [0, upper, 0], spin },
    { mesh: meshes.holesA, material: 'hole', move: [0, upper, 0], spin },
    { mesh: meshes.halfB, material: 'blue', move: [0, lower, 0], spin },
    { mesh: meshes.holesB, material: 'hole', move: [0, lower, 0], spin },
    ...(position > 0 ? [{ mesh: meshes.keys, material: 'amber', move: [0, 40 * (1 - keys), 0], spin } satisfies ModelPart] : []),
    ...(position > 2 ? [{ mesh: meshes.ties, material: 'metal', stretch: [1, band, band], spin } satisfies ModelPart] : []),
    { mesh: meshes.flatCable, material: 'slate' },
  ];
}

function stopperAssembly(position: number): ModelPart[] {
  const meshes = stopperMeshes();
  const pads = between(position, 0, 1);
  const cable = between(position, 1, 2);
  const close = between(position, 2, 3);
  const tie = between(position, 3, 4);
  const bracket = STOPPER_CLOSED.bracket + 16 * (1 - close);
  const pad = STOPPER_CLOSED.pad + 16 * (1 - close);
  return [
    { mesh: meshes.bracketA, material: 'violet', move: [0, 0, bracket] },
    { mesh: meshes.bracketB, material: 'blue', move: [0, 0, -bracket] },
    ...(position > 0 ? ([1, -1] as const).map((side): ModelPart => ({ mesh: meshes.pad, material: 'light', move: [0, 40 * (1 - pads), side * pad] })) : []),
    ...(position > 1 ? [{ mesh: meshes.cable, material: 'slate', move: [0, 40 * (1 - cable), 0] } satisfies ModelPart] : []),
    ...(position > 3 ? [{ mesh: meshes.tie, material: 'metal', move: [0, 0, 0], stretch: [1, 1.25 - 0.25 * tie, (2 * STOPPER_CLOSED.bracket + 5) * (1.4 - 0.4 * tie)] } satisfies ModelPart] : []),
  ];
}

/** Installation guide for 15 rollers and two stoppers, with the scene, animations and checklists. */
export function InstallationGuide() {
  const control = useControlClass();
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [section, setSection] = useState<string>('layout');
  const total = BEFORE.length + FINAL_CHECKS.length;

  // The bar marks the section at the top of the page, counted from below the header, the sticky tabs and this bar.
  useEffect(() => {
    const seen = new IntersectionObserver(
      (entries) => {
        const top = entries.filter((entry) => entry.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (top) setSection(top.target.id.replace('guide-', ''));
      },
      { rootMargin: '-240px 0px -60% 0px' },
    );
    for (const [id] of GUIDE_SECTIONS) {
      const target = document.getElementById(`guide-${id}`);
      if (target) seen.observe(target);
    }
    return () => seen.disconnect();
  }, []);

  const tick = (key: string, on: boolean) => {
    const next = new Set(ticked);
    if (on) next.add(key);
    else next.delete(key);
    setTicked(next);
  };
  const open = (id: string) => {
    document.getElementById(`guide-${id}`)?.scrollIntoView({ block: 'start' });
    setSection(id);
  };

  return (
    <div className="flex flex-col gap-4">
      <DesignHead
        title="Installation guide"
        badge="Both designs tested"
        actions={<Button type="button" size="sm" onClick={() => window.print()} className={control}><FileDown className="size-3.5" strokeWidth={1.5} />Export guide as PDF</Button>}
      >
        For one row of 15 rollers with a stopper at each end. Prepare and test the parts on a workbench first, on a sample of the actual cable.
      </DesignHead>

      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[13rem_minmax(0,1fr)]">
        <nav aria-label="Guide sections" className="print-hidden sticky top-[calc(var(--sticky-tabs,0px)-1rem)] z-20 flex gap-0.5 overflow-x-auto rounded-xl border border-border bg-card p-1.5 no-scrollbar lg:top-[calc(var(--sticky-tabs,0px)-1.5rem)] xl:top-[calc(var(--sticky-tabs,0px)-0.5rem)] xl:flex-col">
          {GUIDE_SECTIONS.map(([id, label], index) => (
            <button key={id} type="button" aria-current={section === id ? 'true' : undefined} onClick={() => open(id)} className={cn('flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-md px-2.5 text-left font-medium transition-colors focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary', control, section === id ? 'bg-segment-active font-semibold text-foreground' : 'text-muted-foreground hover:text-foreground')}>
              <span aria-hidden="true" className="font-mono tabular-nums text-muted-foreground">{index + 1}</span>
              {label}
            </button>
          ))}
        </nav>

        <div className="flex min-w-0 flex-col gap-4">
      <Warning title="Check the cable size before printing.">The roller is set to a 60 mm diameter, 200 mm length, 1.6 mm wall thickness, end design B, a 20 mm cable opening and drainage holes turned on. Check these settings against your cable. The stopper assumes a flat cable of 5.2 × 2 mm. Measure your cable and check that the 20 mm opening leaves space around it at both ends and at the middle support. For flat cable, also measure diagonally from one corner to the opposite corner.</Warning>

      <DesignCard id="guide-layout" icon={Boxes} title="1. How the parts fit together">
        <p>Each roller has two shell halves, five connector keys and two metal cable ties. Each stopper has two brackets, two rubber pads and one metal cable tie. Use one stopper at each end, whether you install one roller or a continuous row of rollers. Each separate row needs its own pair of stoppers.</p>
        <InstallationScene />
        <p>The row of rollers starts just after the pole attachment, with the first stopper nearest the pole. Choose Roller close-up to see all 15 rollers and both stoppers.</p>
        <p><strong className="font-semibold">Layout:</strong> the cable passes through all 15 rollers. A stopper grips the cable at each end of the row. Point the L-shaped legs of both stoppers toward the rollers. Start the row just after the cable attachment on the pole, with the first stopper nearest the pole. Leave enough space between the parts and the pole attachment for the rollers to turn freely. The cable continues to the house attachment, then down the wall.</p>
        <Fine>This 3D view uses the tested roller and stopper models. The pole, house, cable curve, gaps and part positions are examples. They do not show a measured site or predict how the cable carries weight. The 15 roller bodies are each 200 mm long, giving a total of 3,000 mm before gaps and stoppers. Check the available length, gaps, cable fit and tie tightening method at the site. The metal ties shown are examples.</Fine>
        <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
          <Link className={LINK} to="/threats/animal/deterrent/design/roller">Open the roller design and CAD files</Link>
          <Link className={LINK} to="/threats/animal/deterrent/design/stopper">Open the stopper design and CAD files</Link>
        </div>
      </DesignCard>

      <DesignCard id="guide-assembly" icon={Play} title="2. Assemble the roller and stopper">
        <p>Watch how to assemble each part. Choose Play to watch all steps, or use Previous and Next to move one step at a time. The animations use the tested 3D models and show the actual part shapes. The metal ties are examples. Check their fit and tightening method on the actual parts.</p>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <AssemblyAnimation title="Roller" note="Repeat for all 15 rollers · 2 metal ties each" caption="Actual CAD · Ø60 × 200 mm · 1.6 mm wall · 20 mm opening" steps={ROLLER_STEPS} legend={[['violet', 'Shell half A'], ['blue', 'Shell half B'], ['amber', '5 keys'], ['metal', 'Metal ties']]} build={rollerAssembly} view={ROLLER_VIEW} span={[265, 200]} />
          <AssemblyAnimation title="Stopper" note="Fit one at each end · 1 metal tie each" caption="Actual CAD · 22 mm axial length · 30 mm maximum width" steps={STOPPER_STEPS} legend={[['violet', 'Bracket A'], ['blue', 'Bracket B'], ['light', 'Rubber pads'], ['metal', 'Metal tie']]} build={stopperAssembly} view={STOPPER_VIEW} span={[84, 68]} />
        </div>
        <Fine>The roller animation shows how to build one roller. Repeat these steps for all 15 rollers. The stopper animation shows the left end. Turn the other stopper to face the opposite way at the right end, so both sets of L-shaped legs point toward the rollers. Choose Play to start an animation.</Fine>
      </DesignCard>

      <DesignCard id="guide-parts" icon={PackageCheck} title="3. Items to prepare">
        <p>For this installation, prepare 15 rollers, 2 end stoppers and metal cable ties. The quantities below do not include spares. Bring extra ties for testing and replacing any that need to be removed. The 15 roller bodies total 3,000 mm in length. Allow extra space for gaps between rollers, gaps at both ends and the stoppers.</p>
        <div className="overflow-hidden rounded-lg border border-border">
          <TableCard framed={false} label="Items to prepare" minWidth="min-w-[720px]" heads={[{ label: 'Item' }, { label: 'Quantity' }, { label: 'Size and preparation' }]}>
            {KIT.map(([item, quantity, text]) => (
              <tr key={item} className="align-top">
                <td className="w-48 px-4 py-2.5 font-medium text-foreground">{item}</td>
                <td className="w-40 px-4 py-2.5 font-semibold text-foreground">{quantity}</td>
                <td className="px-4 py-2.5 text-muted-foreground">{text}</td>
              </tr>
            ))}
          </TableCard>
        </div>
        <p><strong className="font-semibold">Total kit:</strong> 34 printed halves/brackets + 75 keys, 4 rubber pads and 32 metal ties (30 roller + 2 stopper).</p>
        <div className="grid grid-cols-1 gap-x-6 gap-y-4 md:grid-cols-2">
          <BulletList title="Tools and supplies" items={TOOLS} />
          <BulletList title="Site preparation and records" items={SITE_PREPARATION} />
        </div>
      </DesignCard>

      <DesignCard id="guide-preparation" icon={ListChecks} title="4. Before you install">
        <ul className="flex flex-col gap-3">
          {BEFORE.map(([lead, text]) => (
            <Tick key={lead} id={lead} on={ticked.has(lead)} onChange={tick}><strong className="font-semibold">{lead}</strong> <span className="text-muted-foreground">{text}</span></Tick>
          ))}
        </ul>
      </DesignCard>

      <DesignCard id="guide-steps" icon={Wrench} title="5. Installation steps">
        <ol className="flex max-w-4xl flex-col gap-4">
          {STEPS.map(([title, ...text], index) => (
            <li key={title} className="flex gap-3">
              <span aria-hidden="true" className="flex size-7 shrink-0 items-center justify-center rounded-full bg-brand-primary font-mono text-xs font-semibold text-brand">{index + 1}</span>
              <div className="flex min-w-0 flex-col gap-1.5 pt-0.5">
                <h4 className="text-sm font-semibold text-foreground">{title}</h4>
                {text.map((item) => <p key={item} className="text-muted-foreground">{item}</p>)}
              </div>
            </li>
          ))}
        </ol>
      </DesignCard>

      <DesignCard id="guide-checks" icon={ShieldCheck} title="6. Final checks and handover">
        <ul className="flex flex-col gap-3">
          {FINAL_CHECKS.map((text) => <Tick key={text} id={text} on={ticked.has(text)} onChange={tick}>{text}</Tick>)}
        </ul>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
          <p role="status" className="font-medium">{ticked.size} of {total} preparation and inspection checks complete.</p>
          <Button type="button" variant="outline" size="sm" onClick={() => setTicked(new Set())} className={control}>Reset checks</Button>
        </div>
        <Fine>Your ticks will be cleared when you reload this page. Print or save a PDF to keep the completed checklist.</Fine>
      </DesignCard>

      <Fine>This guide is based on the tested roller and stopper models and their assembly notes. The design does not set a required on-site test load, stopper gap or tie tension. Agree on these with the responsible installation owner after testing with the actual cable. The "tested" label does not give measured results for grip, wear, strength or outdoor lifespan.</Fine>
        </div>
      </div>
    </div>
  );
}

function BulletList({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="flex flex-col gap-2">
      <h4 className="text-sm font-semibold text-foreground">{title}</h4>
      <ul className="list-disc space-y-1.5 pl-4 text-muted-foreground">{items.map((item) => <li key={item}>{item}</li>)}</ul>
    </div>
  );
}

function Tick({ id, on, onChange, children }: { id: string; on: boolean; onChange: (id: string, on: boolean) => void; children: ReactNode }) {
  return (
    <li>
      <label className="flex cursor-pointer items-start gap-2.5">
        <Checkbox checked={on} onCheckedChange={(checked) => onChange(id, checked === true)} className="print-preserve mt-0.5" />
        <span className="min-w-0">{children}</span>
      </label>
    </li>
  );
}

const SCENE_SPAN = [16.5, 8.6] as const;
const SCENE_VIEWS = [
  { id: 'all', label: 'Pole to house' },
  { id: 'row', label: 'Roller close-up' },
  { id: 'pole', label: 'Pole attachment close-up' },
] as const;
type SceneView = (typeof SCENE_VIEWS)[number]['id'];

function sceneView(id: SceneView): View {
  const { rowCentre, rowStart } = sceneMeshes();
  if (id === 'row') return { yaw: -0.15, pitch: 0.25, zoom: 4.3, centre: rowCentre };
  if (id === 'pole') return { yaw: -0.3, pitch: 0.25, zoom: 4.9, centre: rowStart };
  return { yaw: -0.12, pitch: 0.28, zoom: 1, centre: [0.9, 3.15, 0] };
}

/** The example scene: a drop cable from a pole to a house, with the row of rollers near the pole. */
function InstallationScene() {
  const control = useControlClass();
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const [chosen, setChosen] = useState<SceneView>('all');
  const [view, setView] = useState<View>(() => sceneView('all'));
  const [size, setSize] = useState({ width: 0, height: 0 });
  const parts = useMemo<ModelPart[]>(() => {
    const scene = sceneMeshes();
    return [
      { mesh: scene.ground, material: 'green', shade: 0.45 },
      { mesh: poleMesh(), material: 'metal' },
      { mesh: scene.house, material: 'wall' },
      { mesh: scene.roof, material: 'red', shade: 0.7 },
      { mesh: scene.door, material: 'amber' },
      { mesh: scene.glass, material: 'blue' },
      { mesh: scene.frame, material: 'light' },
      { mesh: scene.cable, material: 'light' },
      { mesh: scene.coil, material: 'light' },
      { mesh: scene.clamp, material: 'light' },
      { mesh: scene.rollersA, material: 'violet' },
      { mesh: scene.rollersB, material: 'blue' },
      { mesh: scene.stoppersA, material: 'amber' },
      { mesh: scene.stoppersB, material: 'amber' },
      { mesh: scene.pads, material: 'light' },
    ];
  }, []);
  const hold = useCallback((node: HTMLCanvasElement | null) => void (canvas.current = node), []);
  useEffect(() => {
    const node = canvas.current;
    if (!node) return;
    const watch = new ResizeObserver(() => setSize({ width: node.clientWidth, height: node.clientHeight }));
    watch.observe(node);
    return () => watch.disconnect();
  }, []);

  const choose = (id: SceneView) => {
    setChosen(id);
    setView(sceneView(id));
  };
  const labels = useMemo(() => {
    const { rowCentre } = sceneMeshes();
    const scale = Math.min(size.width / SCENE_SPAN[0], size.height / SCENE_SPAN[1]) * view.zoom;
    return ([['Telecom pole', [-6, 7.35, 0]], ['15 rollers + 2 stoppers · pole end', [rowCentre[0] + 0.4, rowCentre[1] + 0.55, rowCentre[2]]], ['House attachment', [3, 3.2, 1.2]]] as const).flatMap(([label, point]) => {
      const [x, y] = toView(view, point);
      const at = { left: size.width / 2 + x * scale, top: size.height / 2 - y * scale };
      return at.left > 40 && at.left < size.width - 40 && at.top > 40 && at.top < size.height - 10 ? [{ label, at }] : [];
    });
  }, [size, view]);

  const save = () => {
    const node = canvas.current;
    if (!node) return;
    // The model is transparent, so the frame colour goes behind it.
    const copy = document.createElement('canvas');
    copy.width = node.width;
    copy.height = node.height;
    const context = copy.getContext('2d');
    if (!context) return;
    context.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--background').trim();
    context.fillRect(0, 0, copy.width, copy.height);
    context.drawImage(node, 0, 0);
    const link = document.createElement('a');
    link.download = `roller-installation-${chosen}.png`;
    link.href = copy.toDataURL('image/png');
    link.click();
  };

  return (
    <div className="flex flex-col gap-3">
      <h4 className="text-sm font-semibold text-foreground">Pole-to-house installation · overview</h4>
      <div className="relative overflow-hidden rounded-lg border border-border bg-background">
        <ModelCanvas canvasRef={hold} label="Drop cable from a telecom pole to a house, with 15 rollers and two stoppers near the pole" parts={parts} view={view} span={SCENE_SPAN} onView={setView} onReset={() => choose(chosen)} className="h-80 lg:h-[28rem]" />
        <p className="pointer-events-none absolute left-3 top-3 text-xs font-medium text-muted-foreground">Pole-to-house drop cable · CAD installation scene</p>
        {labels.map(({ label, at }) => (
          <span key={label} style={at} className="print-hidden pointer-events-none absolute -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-md border border-border bg-card px-1.5 py-0.5 text-xs font-medium text-foreground">{label}</span>
        ))}
        <div className="absolute bottom-3 right-3"><ZoomControl view={view} onView={setView} /></div>
      </div>
      <div className="print-hidden flex flex-wrap items-center gap-2">
        {SCENE_VIEWS.map(({ id, label }) => (
          <Button key={id} type="button" variant={chosen === id ? 'default' : 'outline'} size="sm" aria-pressed={chosen === id} onClick={() => choose(id)} className={control}>{label}</Button>
        ))}
        <Button type="button" variant="outline" size="sm" onClick={save} className={cn(control, 'ml-auto')}><Download className="size-3.5" strokeWidth={1.5} />Save scene image</Button>
      </div>
    </div>
  );
}
