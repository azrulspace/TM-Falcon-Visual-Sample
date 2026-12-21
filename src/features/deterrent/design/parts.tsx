import type { ReactNode } from 'react';
import { Download, TriangleAlert, ZoomIn, ZoomOut, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';
import { clampZoom, ZOOM_MAX, ZOOM_MIN, type Material, type View } from './ModelCanvas';

/** Title block of a design reference: small label, title and intro paragraphs. */
export function DesignHead({ label, title, children }: { label: string; title: string; children: ReactNode }) {
  return (
    <div className="flex max-w-4xl flex-col gap-2">
      <p className="text-xs font-semibold uppercase tracking-wider text-link">{label}</p>
      <h2 className="text-2xl font-semibold tracking-tight text-foreground">{title}</h2>
      <div className="flex flex-col gap-2 text-sm text-muted-foreground">{children}</div>
    </div>
  );
}

/** Card of a design page: title, text, then any content. */
export function DesignCard({ title, id, children, className }: { title: string; id?: string; children: ReactNode; className?: string }) {
  return (
    <section id={id} aria-label={title} className={cn('flex scroll-mt-16 flex-col gap-3 rounded-xl border border-border bg-card p-4 text-sm text-foreground shadow-xs', className)}>
      <h3 className="text-sm font-semibold text-foreground">{title}</h3>
      {children}
    </section>
  );
}

/** Small print under the main text of a design card. */
export function Fine({ children }: { children: ReactNode }) {
  return <p className="text-xs text-muted-foreground">{children}</p>;
}

/** Label and value rows. */
export function SpecRows({ rows }: { rows: ReadonlyArray<readonly [label: string, value: string]> }) {
  return (
    <dl className="divide-y divide-border border-y border-border text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="grid grid-cols-1 gap-x-6 gap-y-0.5 py-2.5 sm:grid-cols-[14rem_minmax(0,1fr)]">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="text-foreground">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function useControlClass() {
  return useUiMode().isTablet ? 'h-11 px-4 text-sm gap-1.5' : 'h-8 px-3 text-xs gap-1.5';
}

/** A file or link that this prototype does not hold. The tooltip says so. */
export function MissingFile({ label, icon: Icon = Download, reason = 'Not available yet. The print files are not part of this prototype.' }: { label: string; icon?: LucideIcon; reason?: string }) {
  const control = useControlClass();
  return (
    <Tooltip>
      <TooltipTrigger render={<span className="inline-flex"><Button variant="outline" size="sm" disabled className={control}><Icon className="size-3.5" strokeWidth={1.5} />{label}</Button></span>} />
      <TooltipContent className="text-xs">{reason}</TooltipContent>
    </Tooltip>
  );
}

/** Warning box with a bold first line. */
export function Warning({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <div className="flex items-start gap-2.5 rounded-lg border border-status-warning-border bg-status-warning-tint p-3 text-sm text-foreground">
      <TriangleAlert className="mt-0.5 size-4 shrink-0 text-status-warning" strokeWidth={1.5} aria-hidden="true" />
      <div className="flex flex-col gap-1">
        {title && <p className="font-semibold">{title}</p>}
        <p>{children}</p>
      </div>
    </div>
  );
}

const DOTS: Partial<Record<Material, string>> = {
  violet: 'bg-category-purple',
  blue: 'bg-category-blue',
  amber: 'bg-category-amber',
  metal: 'bg-current',
  light: 'bg-foreground',
};

/** Colour key of a model. */
export function Legend({ items }: { items: ReadonlyArray<readonly [material: Material, label: string]> }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {items.map(([material, label]) => (
        <li key={label} className="flex items-center gap-1.5">
          <span aria-hidden="true" className={cn('size-2 shrink-0 rounded-full', DOTS[material])} />
          {label}
        </li>
      ))}
    </ul>
  );
}

const RANGE = 'h-1 cursor-pointer accent-primary focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary';

/** A labelled slider from 0 to 100. */
export function SliderField({ id, label, value, onChange }: { id: string; label: string; value: number; onChange: (value: number) => void }) {
  return (
    <div className="print-hidden flex items-center gap-3 text-xs">
      <label htmlFor={id} className="shrink-0 font-medium text-foreground">{label}</label>
      <input id={id} type="range" min={0} max={100} value={value} onChange={(event) => onChange(Number(event.target.value))} className={cn(RANGE, 'w-full max-w-xs')} />
    </div>
  );
}

/** Zoom out, slider, zoom in and the current percentage. */
export function ZoomControl({ view, onView }: { view: View; onView: (view: View) => void }) {
  const set = (zoom: number) => onView({ ...view, zoom: clampZoom(zoom) });
  return (
    <div className="print-hidden flex items-center gap-1.5 rounded-lg border border-border bg-card px-2 py-1 text-xs shadow-xs">
      <label htmlFor="model-zoom" className="font-medium text-muted-foreground">Zoom</label>
      <Button type="button" variant="ghost" size="icon-sm" aria-label="Zoom out" onClick={() => set(view.zoom / 1.2)}><ZoomOut className="size-3.5" strokeWidth={1.5} /></Button>
      <input id="model-zoom" type="range" min={ZOOM_MIN * 100} max={ZOOM_MAX * 100} value={Math.round(view.zoom * 100)} onChange={(event) => set(Number(event.target.value) / 100)} className={cn(RANGE, 'w-24')} />
      <Button type="button" variant="ghost" size="icon-sm" aria-label="Zoom in" onClick={() => set(view.zoom * 1.2)}><ZoomIn className="size-3.5" strokeWidth={1.5} /></Button>
      <span className="w-10 text-right font-mono tabular-nums text-foreground">{Math.round(view.zoom * 100)}%</span>
    </div>
  );
}
