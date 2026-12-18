import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownRight, ArrowRight, ArrowUpRight, ChevronDown, ChevronRight, Database, Info, type LucideIcon } from 'lucide-react';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';

/**
 * Bento building blocks of the analysis pages (Animal and rodent, Predictive): a card with an
 * optional inset panel, number tiles, the source line and two ways to keep long text out of the
 * way (an info popover and a details disclosure). Token classes only.
 */

const FOCUS = 'focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary';

/** A small (i) button that opens a popover with the longer explanation. Works with touch and keyboard. */
export function InfoTip({ label, children, className, side = 'bottom' }: { label: string; children: ReactNode; className?: string; side?: 'top' | 'bottom' | 'left' | 'right' }) {
  const { isTablet } = useUiMode();
  return (
    <Popover>
      <PopoverTrigger
        render={
          <button
            type="button"
            aria-label={`About ${label}`}
            className={cn('inline-flex shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-foreground data-[popup-open]:text-foreground', isTablet ? 'size-11' : 'size-6', FOCUS, className)}
          />
        }
      >
        <Info className={isTablet ? 'size-4' : 'size-3.5'} strokeWidth={1.75} />
      </PopoverTrigger>
      <PopoverContent side={side} align="start" className="max-h-80 w-80 overflow-y-auto overscroll-contain border border-border p-3 text-xs text-foreground">
        <p className="font-semibold">{label[0].toUpperCase() + label.slice(1)}</p>
        <div className="flex flex-col gap-2 text-muted-foreground">{children}</div>
      </PopoverContent>
    </Popover>
  );
}

/**
 * The source of a figure in one short line. The text after the first colon (the fields used) opens
 * from the info button, so a card ends with "Source · TM NTT FIBER 2025 and 2026 (i)".
 */
export function SourceNote({ children, className }: { children: string; className?: string }) {
  const cut = children.indexOf(': ');
  const name = cut > 0 ? children.slice(0, cut) : children;
  const fields = cut > 0 ? children.slice(cut + 2) : null;
  return (
    <p className={cn('flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground', className)}>
      <Database aria-hidden="true" className="size-3 shrink-0" strokeWidth={1.75} />
      <span className="min-w-0 truncate">Source · {name}</span>
      {fields && (
        <InfoTip label="the source" side="top">
          <p className="text-foreground">{name}</p>
          <p>Fields used: {fields}</p>
        </InfoTip>
      )}
    </p>
  );
}

/**
 * Icon tiles of the card headers. Quiet on purpose: blue stays for data marks and the one primary action,
 * so a header tile is a card tile with a border, and a status tone uses the status pill formula.
 */
const TILE_TONES = {
  brand: 'border-border bg-card text-foreground',
  neutral: 'border-border bg-card text-muted-foreground',
  info: 'border-status-info-border bg-status-info-tint text-status-info',
  online: 'border-status-online-border bg-status-online-tint text-status-online',
  critical: 'border-status-offline-border bg-status-offline-tint text-destructive',
  warning: 'border-status-warning-border bg-status-warning-tint text-status-warning',
} as const;
export type TileTone = keyof typeof TILE_TONES;

/** The header icon: a small bordered tile, so each card is easy to find while scanning. */
export function IconTile({ icon: Icon, tone = 'brand', className }: { icon: LucideIcon; tone?: TileTone; className?: string }) {
  return (
    <span aria-hidden="true" className={cn('flex size-8 shrink-0 items-center justify-center rounded-lg border', TILE_TONES[tone], className)}>
      <Icon className="size-4" strokeWidth={1.75} />
    </span>
  );
}

export interface BentoCardProps {
  title: ReactNode;
  /** Label for the info button and screen readers when `title` is not plain text. */
  label?: string;
  icon?: LucideIcon;
  tone?: TileTone;
  /** One short sentence under the title. */
  description?: ReactNode;
  /** The longer explanation, opened from the (i) beside the title. */
  info?: ReactNode;
  action?: ReactNode;
  /** Source line at the foot of the card. */
  source?: string;
  footer?: ReactNode;
  /** No padding inside the panel, for tables and lists that run to its edge. */
  flush?: boolean;
  headingLevel?: 'h2' | 'h3';
  className?: string;
  bodyClassName?: string;
  children: ReactNode;
}

/**
 * The bento frame, shared by every tray on the threat and Predictive pages so they cannot drift apart.
 * Layers: page `bg-background`, tray `bg-muted` (never the page colour, or the tray turns into a stray outline),
 * panel `bg-card`, tiles inside the panel `bg-muted`.
 * The 6 px tray inset with a 6 px panel radius keeps the corners concentric with the 12 px tray (6 + 6 = 12).
 * Header and footer use `px-4`, so their text lines up with the panel content (inset + border + `p-4`).
 */
export const BENTO_SHELL = 'flex min-w-0 flex-col rounded-xl border border-border bg-muted p-1.5 shadow-xs';
export const BENTO_HEAD = 'flex items-start justify-between gap-3 px-4 pb-3 pt-2';
export const BENTO_PANEL = 'flex min-h-0 min-w-0 flex-1 flex-col rounded-md border border-border bg-card shadow-xs';
export const BENTO_FOOT = 'flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 pb-1 pt-2.5';

/**
 * The bento card: a shell that holds the header (icon tile, title, info, action) and the source
 * line, around a raised panel with the content. Shell radius 12 = panel radius 8 + the 4 px inset.
 */
export function BentoCard({ title, label, icon, tone = 'brand', description, info, action, source, footer, flush = false, headingLevel = 'h2', className, bodyClassName, children }: BentoCardProps) {
  const Heading = headingLevel;
  const name = label ?? (typeof title === 'string' ? title : 'this card');
  return (
    <section aria-label={name} className={cn(BENTO_SHELL, className)}>
      <div className={BENTO_HEAD}>
        <div className="flex min-w-0 items-center gap-3">
          {icon && <IconTile icon={icon} tone={tone} />}
          <div className="flex min-w-0 flex-col">
            <div className="flex min-h-6 items-center gap-1">
              <Heading className="text-sm font-semibold text-foreground">{title}</Heading>
              {info && <InfoTip label={name.toLowerCase()}>{info}</InfoTip>}
            </div>
            {description && <p className="text-xs text-muted-foreground">{description}</p>}
          </div>
        </div>
        {action && <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">{action}</div>}
      </div>
      <div className={cn(BENTO_PANEL, flush ? 'overflow-hidden' : 'gap-4 p-4', bodyClassName)}>{children}</div>
      {(source || footer) && (
        <div className={BENTO_FOOT}>
          {source && <SourceNote>{source}</SourceNote>}
          {footer}
        </div>
      )}
    </section>
  );
}

/** A change beside a figure: arrow and value, in the tone the reader should take it in. */
export function Delta({ value, direction, tone = 'neutral' }: { value: ReactNode; direction: 'up' | 'down' | 'flat'; tone?: 'good' | 'bad' | 'neutral' }) {
  const Arrow = direction === 'up' ? ArrowUpRight : direction === 'down' ? ArrowDownRight : ArrowRight;
  return (
    <span className={cn('inline-flex items-center gap-0.5 whitespace-nowrap text-xs font-semibold tabular-nums', tone === 'good' ? 'text-status-online' : tone === 'bad' ? 'text-destructive' : 'text-muted-foreground')}>
      <Arrow aria-hidden="true" className="size-3.5" strokeWidth={2.25} />
      {value}
    </span>
  );
}

/** Small bars of a recent series, the last one in the accent colour. */
export function Sparkbars({ values, label, className }: { values: readonly number[]; label: string; className?: string }) {
  const max = Math.max(1, ...values);
  return (
    <span role="img" aria-label={label} className={cn('flex h-10 shrink-0 items-end gap-[3px]', className)}>
      {values.map((value, index) => (
        <span key={index} className={cn('block w-1.5 rounded-t-[2px]', index === values.length - 1 ? 'bg-primary' : 'bg-border-strong')} style={{ height: `${Math.max(8, (value / max) * 100)}%` }} />
      ))}
    </span>
  );
}

export interface MetricItem {
  key: string;
  label: ReactNode;
  value: ReactNode;
  delta?: ReactNode;
  caption?: ReactNode;
  spark?: { values: readonly number[]; label: string };
  info?: ReactNode;
  infoLabel?: string;
  /** Opens the page that explains the figure. */
  to?: string;
  tone?: 'default' | 'link' | 'online' | 'warning' | 'critical' | 'info';
}

/** KPI cells with deltas and sparkbars in one card (Metrics strip). A cell with `to` is a link. */
export function MetricStrip({ title, description, icon, tone, info, action, source, items, className }: { title: string; description?: ReactNode; icon?: LucideIcon; tone?: TileTone; info?: ReactNode; action?: ReactNode; source?: string; items: readonly MetricItem[]; className?: string }) {
  const columns = items.length >= 4 ? 'lg:grid-cols-4' : items.length === 3 ? 'lg:grid-cols-3' : items.length === 2 ? 'sm:grid-cols-2' : '';
  return (
    <BentoCard title={title} description={description} icon={icon} tone={tone} info={info} action={action} source={source} flush className={className}>
      <dl className={cn('grid grid-cols-1 sm:grid-cols-2', items.length >= 5 ? 'lg:grid-cols-5' : columns)}>
        {items.map((item, index) => {
          const body = (
            <>
              <dt className="flex items-center gap-1 text-xs text-muted-foreground group-hover:text-foreground">
                <span className="min-w-0">{item.label}</span>
                {item.to ? <ChevronRight aria-hidden="true" className="ml-auto size-3.5 shrink-0 transition-transform group-hover:translate-x-0.5" /> : item.info ? <InfoTip label={item.infoLabel ?? (typeof item.label === 'string' ? item.label.toLowerCase() : 'this figure')}>{item.info}</InfoTip> : null}
              </dt>
              <dd className="flex items-end justify-between gap-3">
                <span className="flex min-w-0 flex-col gap-1">
                  <span className="flex flex-wrap items-baseline gap-x-2">
                    <span className={cn('type-32 whitespace-nowrap font-semibold tabular-nums tracking-tight', TONES[item.tone ?? 'default'])}>{item.value}</span>
                    {item.delta}
                  </span>
                  {item.caption && <span className="text-xs text-muted-foreground">{item.caption}</span>}
                </span>
                {item.spark && <Sparkbars values={item.spark.values} label={item.spark.label} />}
              </dd>
            </>
          );
          const cell = cn('group flex min-w-0 flex-col gap-2 border-border p-4', index > 0 && 'border-t sm:border-t-0', index % 2 === 1 && 'sm:border-l', index >= 2 && 'sm:border-t lg:border-t-0', index > 0 && 'lg:border-l');
          return item.to ? (
            <Link key={item.key} to={item.to} className={cn(cell, 'transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary')}>
              {body}
            </Link>
          ) : (
            <div key={item.key} className={cell}>
              {body}
            </div>
          );
        })}
      </dl>
    </BentoCard>
  );
}

const TONES = {
  default: 'text-foreground',
  link: 'text-link',
  online: 'text-status-online',
  warning: 'text-status-warning',
  critical: 'text-destructive',
  info: 'text-status-info',
} as const;
const ICON_TONES = {
  default: 'bg-muted text-muted-foreground',
  link: 'bg-muted text-link',
  online: 'bg-status-online-tint text-status-online',
  warning: 'bg-status-warning-tint text-status-warning',
  critical: 'bg-status-offline-tint text-destructive',
  info: 'bg-status-info-tint text-status-info',
} as const;
export type StatTone = keyof typeof TONES;

export interface StatTileProps {
  label: ReactNode;
  value: ReactNode;
  /** A short line under the value. */
  hint?: ReactNode;
  /** The longer explanation of the figure, in a popover. */
  info?: ReactNode;
  infoLabel?: string;
  icon?: LucideIcon;
  tone?: StatTone;
  /** `hero` for the one figure a page leads with. */
  size?: 'default' | 'hero';
  /** `inset` sits inside a plain card (muted fill); `raised` sits inside an inset panel (card fill). */
  variant?: 'card' | 'inset' | 'raised';
  /** Opens a page: the tile becomes a link with a chevron. */
  to?: string;
  className?: string;
  children?: ReactNode;
}

/** One figure: label, value, an optional hint and drawing. Links to the page that explains it when `to` is set. */
export function StatTile({ label, value, hint, info, infoLabel, icon: Icon, tone = 'default', size = 'default', variant = 'card', to, className, children }: StatTileProps) {
  const frame = cn(
    'group relative flex min-w-0 flex-col gap-1.5 text-left',
    variant === 'card' ? 'rounded-xl border border-border bg-card p-4 shadow-xs' : variant === 'raised' ? 'rounded-lg bg-card p-3.5' : 'rounded-lg bg-muted p-3.5',
    to && 'transition-colors hover:border-border-strong focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary',
    className,
  );
  const body = (
    <>
      <div className="flex items-start justify-between gap-2">
        <span className="flex min-w-0 items-center gap-2">
          {Icon && (
            <span aria-hidden="true" className={cn('flex size-7 shrink-0 items-center justify-center rounded-md', ICON_TONES[tone])}>
              <Icon className="size-4" strokeWidth={1.75} />
            </span>
          )}
          <span className="min-w-0 text-xs text-muted-foreground group-hover:text-foreground">{label}</span>
        </span>
        {to ? <ChevronRight aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" /> : info ? <InfoTip label={infoLabel ?? (typeof label === 'string' ? label.toLowerCase() : 'this figure')}>{info}</InfoTip> : null}
      </div>
      <span className={cn('whitespace-nowrap font-bold tabular-nums tracking-tight', size === 'hero' ? 'type-40' : 'text-2xl', TONES[tone])}>{value}</span>
      {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
      {children}
    </>
  );
  return to ? (
    <Link to={to} className={frame}>
      {body}
    </Link>
  ) : (
    <div className={frame}>{body}</div>
  );
}

/** A heading between groups of cards: title, one line and optional actions on the right. */
export function BentoHeading({ title, description, action, id }: { title: string; description?: ReactNode; action?: ReactNode; id?: string }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2 pt-2">
      <div className="flex min-w-0 flex-col gap-0.5">
        <h2 id={id} className="text-sm font-semibold text-foreground">
          {title}
        </h2>
        {description && <p className="text-xs text-muted-foreground">{description}</p>}
      </div>
      {action && <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div>}
    </div>
  );
}

/** Long text folded away: a row that opens to show how a figure was counted, the limits, and so on. */
export function Details({ title, children, defaultOpen = false, className }: { title: string; children: ReactNode; defaultOpen?: boolean; className?: string }) {
  const { isTablet } = useUiMode();
  return (
    <Collapsible defaultOpen={defaultOpen} className={cn('rounded-lg border border-border bg-card', className)}>
      <CollapsibleTrigger className={cn('group flex w-full items-center justify-between gap-2 rounded-lg px-3 text-left text-xs font-medium text-foreground transition-colors hover:bg-muted', isTablet ? 'min-h-11' : 'min-h-9', FOCUS)}>
        {title}
        <ChevronDown aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground transition-transform duration-200 group-data-[state=open]:rotate-180" />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className="flex flex-col gap-2 border-t border-border px-3 py-3 text-xs text-muted-foreground">{children}</div>
      </CollapsibleContent>
    </Collapsible>
  );
}

/** A horizontal meter: label, bar and value. `track` is drawn so a short bar still reads as a share. */
export function MeterRow({ label, value, share, count, strong = false, tone = 'bg-primary', compare }: { label: ReactNode; value: ReactNode; /** 0 to 100. */ share: number; count?: ReactNode; strong?: boolean; tone?: string; /** A thin second bar (0 to 100) to compare with. */ compare?: number }) {
  return (
    <li className="grid grid-cols-[minmax(6rem,9rem)_minmax(0,1fr)_auto] items-center gap-3 text-xs">
      <span className={cn('min-w-0 truncate', strong ? 'font-semibold text-foreground' : 'text-foreground')}>{label}</span>
      <span aria-hidden="true" className="flex flex-col gap-1">
        <span className="block h-2 overflow-hidden rounded-full bg-border">
          <span className={cn('block h-full rounded-full', tone)} style={{ width: `${Math.min(100, share)}%`, minWidth: share > 0 ? 3 : 0 }} />
        </span>
        {compare !== undefined && (
          <span className="block h-1 overflow-hidden rounded-full bg-border">
            <span className="block h-full rounded-full bg-status-stale" style={{ width: `${Math.min(100, compare)}%` }} />
          </span>
        )}
      </span>
      <span className="flex items-baseline justify-end gap-2 whitespace-nowrap tabular-nums">
        <span className="w-10 text-right font-semibold text-foreground">{value}</span>
        {count !== undefined && <span className="w-12 text-right text-muted-foreground">{count}</span>}
      </span>
    </li>
  );
}
