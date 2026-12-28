import type { ReactNode } from 'react';
import { Download, TriangleAlert, ZoomIn, ZoomOut, type LucideIcon } from 'lucide-react';
import { BENTO_PANEL, BENTO_SHELL, BentoCard } from '@/components/common/Bento';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useToast } from '@/contexts/ToastContext';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';
import type { Mesh } from './mesh';
import { downloadStl } from './stl';
import { clampZoom, ZOOM_MAX, ZOOM_MIN, type Material, type View } from './ModelCanvas';

/** Title block of a design reference: title, state, one line of purpose and the page actions. */
export function DesignHead({ title, badge, children, actions }: { title: string; badge: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="flex min-w-0 max-w-3xl flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-2xl font-semibold tracking-tight text-foreground">{title}</h2>
          <span className="inline-flex h-6 items-center rounded-[6px] border border-status-online-border bg-status-online-tint px-2 text-xs font-medium text-status-online">{badge}</span>
        </div>
        <p className="text-xs text-muted-foreground">{children}</p>
      </div>
      {actions && <div className="print-hidden flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/** The figures people look for first, in a grid of small tiles. */
export function KeyFigures({ items }: { items: ReadonlyArray<readonly [label: string, value: string]> }) {
  return (
    <dl className="grid grid-cols-2 gap-2 text-xs">
      {items.map(([label, value]) => (
        <div key={label} className="flex flex-col gap-0.5 rounded-lg bg-muted px-3 py-2.5">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="text-sm font-semibold tabular-nums text-foreground">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The model and its side panel: the picture first, key figures and files beside it. */
export function DesignStage({ label, controls, model, footer, aside }: { label: string; controls: ReactNode; model: ReactNode; footer: ReactNode; aside: ReactNode }) {
  return (
    <div className="grid grid-cols-1 items-stretch gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
      <section aria-label={label} className={BENTO_SHELL}>
        <div className={cn(BENTO_PANEL, 'flex-1 gap-3 p-4')}>
          {controls}
          {model}
          {footer}
        </div>
      </section>
      <div className="flex min-w-0 flex-col gap-4">{aside}</div>
    </div>
  );
}

/** Rows that download one model file each. */
export function ModelFiles({ files }: { files: ReadonlyArray<{ label: string; detail: string; name: string; mesh: () => Mesh }> }) {
  const { addToast } = useToast();
  return (
    <>
      <ul className="print-hidden flex flex-col divide-y divide-border overflow-hidden rounded-lg border border-border">
        {files.map((file) => (
          <li key={file.name}>
            <button
              type="button"
              onClick={() => {
                downloadStl(file.mesh(), file.name);
                addToast('success', `Downloaded ${file.name}.stl.`);
              }}
              className="flex min-h-11 w-full items-center gap-3 px-3 py-2 text-left text-xs transition-colors hover:bg-muted focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary"
            >
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="font-medium text-foreground">{file.label}</span>
                <span className="text-muted-foreground">{file.detail}</span>
              </span>
              <span className="flex shrink-0 items-center gap-1.5 text-link">
                STL
                <Download aria-hidden="true" className="size-3.5" strokeWidth={1.5} />
              </span>
            </button>
          </li>
        ))}
      </ul>
      <Fine>These files hold the model shown here, in millimetres. They are for viewing and measuring in CAD. The final print files are not part of this prototype.</Fine>
    </>
  );
}

/** Card of a design page: the bento frame of the threat pages, with text or any content. */
export function DesignCard({ title, id, icon, description, action, children, className }: { title: string; id?: string; icon?: LucideIcon; description?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div id={id} className={cn('scroll-mt-[calc(var(--sticky-tabs,0px)+4rem)] xl:scroll-mt-[calc(var(--sticky-tabs,0px)+1rem)]', className)}>
      <BentoCard title={title} icon={icon} description={description} action={action} className="h-full" bodyClassName="flex flex-1 flex-col gap-3 text-sm text-foreground">
        {children}
      </BentoCard>
    </div>
  );
}

/** Small print under the main text of a design card. */
export function Fine({ children }: { children: ReactNode }) {
  return <p className="text-xs text-muted-foreground">{children}</p>;
}

/** Label and value rows. */
export function SpecRows({ rows }: { rows: ReadonlyArray<readonly [label: string, value: string]> }) {
  return (
    <dl className="divide-y divide-border text-xs">
      {rows.map(([label, value]) => (
        <div key={label} className="grid grid-cols-1 gap-x-6 gap-y-0.5 py-2.5 first:pt-0 last:pb-0 sm:grid-cols-[10rem_minmax(0,1fr)]">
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
