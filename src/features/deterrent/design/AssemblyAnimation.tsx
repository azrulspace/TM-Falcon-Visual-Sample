import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';
import { ModelCanvas, type Material, type ModelPart, type View } from './ModelCanvas';
import { Fine, Legend, useControlClass } from './parts';

interface AssemblyAnimationProps {
  title: string;
  note: string;
  /** Line under the model, for example its real size. */
  caption: string;
  steps: ReadonlyArray<readonly [title: string, text: string]>;
  legend: ReadonlyArray<readonly [Material, string]>;
  /** Parts at a position: 0 is step 1, 1 is step 2 and so on, with the movement in between. */
  build: (position: number) => ModelPart[];
  view: View;
  span: readonly [number, number];
}

const MOVE_MS = 900;
const HOLD_MS = 2200;

/** Assembly steps of one part, played as a 3D animation or moved one step at a time. */
export function AssemblyAnimation({ title, note, caption, steps, legend, build, view: start, span }: AssemblyAnimationProps) {
  const control = useControlClass();
  const { isTablet } = useUiMode();
  const [step, setStep] = useState(0);
  const [position, setPosition] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [view, setView] = useState(start);
  const at = useRef(0);
  const last = steps.length - 1;

  // Move the parts to the step. People who ask for less motion see the end position at once.
  useEffect(() => {
    const from = at.current;
    if (from === step) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      at.current = step;
      setPosition(step);
      return;
    }
    let frame = 0;
    const begin = performance.now();
    const tick = (now: number) => {
      const share = Math.min(1, Math.max(0, now - begin) / MOVE_MS);
      const eased = share * share * (3 - 2 * share);
      at.current = from + (step - from) * eased;
      setPosition(at.current);
      if (share < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [step]);

  useEffect(() => {
    if (!playing) return;
    if (step === last) {
      const stop = setTimeout(() => setPlaying(false), MOVE_MS);
      return () => clearTimeout(stop);
    }
    const next = setTimeout(() => setStep(step + 1), step === 0 ? 900 : MOVE_MS + HOLD_MS);
    return () => clearTimeout(next);
  }, [playing, step, last]);

  const go = (next: number) => {
    setPlaying(false);
    setStep(Math.min(last, Math.max(0, next)));
  };
  const restart = () => {
    at.current = 0;
    setPosition(0);
    setStep(0);
    setPlaying(true);
  };
  const parts = useMemo(() => build(position), [build, position]);

  return (
    <section aria-label={`${title} assembly`} className="flex min-w-0 flex-col gap-3 rounded-lg border border-border bg-card p-3">
      <div>
        <h4 className="text-sm font-semibold text-foreground">{title}</h4>
        <Fine>{note}</Fine>
      </div>
      <div className="relative overflow-hidden rounded-lg border border-border bg-background">
        <ModelCanvas label={`${title}, step ${step + 1}: ${steps[step][0]}`} parts={parts} view={view} span={span} onView={setView} onReset={() => setView(start)} className="h-72" />
        <span className="absolute left-3 top-3 rounded-md border border-border bg-card px-2 py-0.5 text-xs font-medium tabular-nums text-foreground">Step {step + 1} / {steps.length}</span>
      </div>
      <p className="text-xs text-foreground">{caption}</p>
      <Legend items={legend} />
      <Fine>Drag or use the arrow keys to turn the view. Press Home to reset it. The metal ties are examples; check the band and head sizes on your actual ties.</Fine>
      <div aria-live="polite" className="flex min-h-20 flex-col gap-1 text-sm">
        <p className="font-semibold text-foreground">{steps[step][0]}</p>
        <p className="text-muted-foreground">{steps[step][1]}</p>
      </div>
      <div className="print-hidden flex flex-wrap items-center gap-1.5">
        {steps.map(([name], index) => (
          <button
            key={name}
            type="button"
            aria-label={`Step ${index + 1}: ${name}`}
            aria-current={index === step ? 'step' : undefined}
            onClick={() => go(index)}
            className={cn(
              'rounded-md border font-mono font-medium tabular-nums transition-colors focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary',
              isTablet ? 'size-11 text-sm' : 'size-7 text-xs',
              index === step ? 'border-transparent bg-primary text-primary-foreground' : 'border-border text-muted-foreground hover:bg-muted hover:text-foreground',
            )}
          >
            {index + 1}
          </button>
        ))}
      </div>
      <div className="print-hidden flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" size="sm" disabled={step === 0} onClick={() => go(step - 1)} className={control}><ChevronLeft className="size-3.5" strokeWidth={1.5} />Previous</Button>
        <Button type="button" size="sm" onClick={() => (playing ? setPlaying(false) : step === last ? restart() : setPlaying(true))} className={control}>
          {playing ? <Pause className="size-3.5" strokeWidth={1.5} /> : <Play className="size-3.5" strokeWidth={1.5} />}
          {playing ? 'Pause' : 'Play'}
        </Button>
        <Button type="button" variant="outline" size="sm" disabled={step === last} onClick={() => go(step + 1)} className={control}>Next<ChevronRight className="size-3.5" strokeWidth={1.5} /></Button>
        <Button type="button" variant="ghost" size="sm" onClick={restart} className={cn(control, 'ml-auto')}><RotateCcw className="size-3.5" strokeWidth={1.5} />Replay</Button>
      </div>
    </section>
  );
}
