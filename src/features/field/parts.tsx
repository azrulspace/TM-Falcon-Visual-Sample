/**
 * Building blocks of the field screens: cards, chips, photo capture, the request tracker, rows, the
 * action bar, the place card and the cable picker. Touch first: every control is at least 44 px high.
 */
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Camera, Check, ChevronRight, ClipboardCheck, CloudOff, Hammer, ImagePlus, Minus, Navigation, Plus, ScanEye, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PROTECTION_CABLE_CODE } from '@/features/assets/config';
import { cableLine, closestOnLine } from '@/features/assets/geometry';
import { useAssetsSnapshot, useCategories } from '@/features/assets/hooks';
import { LineMap, type MapLine } from '@/features/assets/LineMap';
import { readImageryCategoryColour, readImageryToken } from '@/features/assets/palette';
import type { RequestStage } from '@/features/preventive/types';
import { useSites } from '@/features/sites/hooks';
import { formatCoordinates } from '@/lib/geo';
import { readPhoto } from '@/lib/readPhoto';
import { cn } from '@/lib/utils';
import { AREA_LEVEL_LABEL, FIELD_CFG, FIELD_MESSAGES } from './config';
import { FIELD_PATHS, trackerStep } from './paths';
import { directionsUrl, placeName } from './place';
import { dueText, type SentTone } from './rules';
import type { AiInsightKind, Task } from './types';

/** A card of a field screen. */
export function FieldCard({ title, icon, action, children, className }: { title?: string; icon?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn('rounded-xl border border-border bg-card p-4 shadow-xs', className)}>
      {(title || action) && (
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
            {icon}
            {title}
          </h2>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

/** A labelled group of a field form, with its inline error. */
export function FieldGroup({ label, hint, error, children, htmlFor }: { label: string; hint?: string; error?: string; children: ReactNode; htmlFor?: string }) {
  const Tag = htmlFor ? 'label' : 'span';
  return (
    <div className="space-y-2">
      <Tag {...(htmlFor && { htmlFor })} className="block text-sm font-semibold text-foreground">
        {label}
      </Tag>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      {children}
      {error && (
        <p role="alert" className="flex items-center gap-1.5 text-xs text-destructive">
          <AlertCircle className="size-3.5 shrink-0" />
          {error}
        </p>
      )}
    </div>
  );
}

export function FieldAlert({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="flex items-start gap-2 rounded-lg border border-status-offline-border bg-status-offline-tint px-3 py-2 text-xs text-destructive">
      <AlertCircle className="mt-0.5 size-4 shrink-0" />
      <span>{children}</span>
    </div>
  );
}

/** Shown after a write was kept in the offline queue. */
export function QueuedNotice({ what }: { what: string }) {
  return (
    <div role="status" className="flex items-start gap-2 rounded-lg border border-status-warning-border bg-status-warning-tint px-3 py-2 text-xs text-foreground">
      <CloudOff className="mt-0.5 size-4 shrink-0 text-status-warning" />
      <span>
        <span className="font-semibold">{FIELD_MESSAGES.pendingSync}.</span> {what} is saved on this device and sent automatically when online.
      </span>
    </div>
  );
}

/** One choice out of a few, as large chips. A chip may be disabled with its reason. */
export function ChipGroup<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: ReadonlyArray<{ value: T; label: string; disabled?: boolean; reason?: string; icon?: ReactNode }>;
  value: T | null;
  onChange: (value: T) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={option.disabled}
            title={option.disabled ? option.reason : undefined}
            onClick={() => onChange(option.value)}
            className={cn(
              'inline-flex h-11 items-center gap-1.5 rounded-lg border px-3.5 text-sm font-medium transition-colors focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary',
              active ? 'border-ring bg-segment-active text-foreground' : 'border-border bg-card text-foreground hover:bg-muted',
              option.disabled && 'cursor-not-allowed text-muted-foreground hover:bg-card',
            )}
          >
            {active && <Check className="size-4 shrink-0" strokeWidth={1.5} />}
            {option.icon}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

/** Takes a photo with the back camera (or picks one), resized and kept as a data URL. */
export function PhotoCapture({ label, value, onChange, compact = false }: { label: string; value: string | null; onChange: (value: string | null) => void; compact?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pick = async (file: File | undefined) => {
    if (!file) return;
    if (!['image/jpeg', 'image/png'].includes(file.type)) {
      setError(FIELD_MESSAGES.photoType);
      return;
    }
    setReading(true);
    setError(null);
    const url = await readPhoto(file, FIELD_CFG.photoMaxSide);
    setReading(false);
    if (!url) setError(FIELD_MESSAGES.photoUnreadable);
    onChange(url);
  };
  return (
    <div className="space-y-1.5">
      <input
        ref={input}
        id={id}
        type="file"
        accept="image/jpeg,image/png"
        capture="environment"
        className="sr-only"
        aria-label={label}
        onChange={(event) => {
          void pick(event.target.files?.[0]);
          event.target.value = '';
        }}
      />
      {value ? (
        <div className={cn('relative overflow-hidden rounded-lg border border-border bg-muted', compact ? 'h-24 w-32' : 'aspect-video w-full')}>
          <img src={value} alt={label} className="size-full object-cover" />
          <div className="absolute right-1.5 top-1.5 flex gap-1.5">
            <Button type="button" size="icon" variant="outline" aria-label={`Replace ${label.toLowerCase()}`} onClick={() => input.current?.click()} className="size-11 bg-card">
              <Camera className="size-4" />
            </Button>
            <Button type="button" size="icon" variant="outline" aria-label={`Remove ${label.toLowerCase()}`} onClick={() => onChange(null)} className="size-11 bg-card">
              <X className="size-4" />
            </Button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => input.current?.click()}
          disabled={reading}
          className={cn(
            'flex w-full flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-border-strong bg-muted text-sm font-medium text-foreground hover:bg-card focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary',
            compact ? 'h-24' : 'h-36',
          )}
        >
          {compact ? <ImagePlus className="size-5 text-muted-foreground" /> : <Camera className="size-6 text-muted-foreground" />}
          {reading ? 'Reading photo...' : label}
        </button>
      )}
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

const STEPS = ['Requested', 'Approved', 'Scheduled', 'Installed'] as const;

/** The four steps of an installation request. A rejected request stops at the second step. */
export function RequestTracker({ stage }: { stage: RequestStage | null }) {
  const reached = trackerStep(stage);
  const rejected = stage === 'Rejected';
  return (
    <ol aria-label="Request status" className="grid grid-cols-4 gap-1.5">
      {STEPS.map((label, index) => {
        const step = index + 1;
        const done = step <= reached || (rejected && step === 1);
        const failed = rejected && step === 2;
        return (
          <li key={label} aria-current={step === reached + 1 && !rejected ? 'step' : undefined} className="flex flex-col gap-1.5">
            <span className={cn('h-1.5 rounded-full', failed ? 'bg-status-offline' : done ? 'bg-primary' : 'bg-muted')} />
            <span className={cn('text-xs', done || failed ? 'font-semibold text-foreground' : 'text-muted-foreground')}>{failed ? 'Rejected' : label}</span>
          </li>
        );
      })}
    </ol>
  );
}

const TASK_ICON = { installation: Hammer, inspection: ClipboardCheck, verify_event: ScanEye } as const;
/** What a person does in a task, in two words. */
export const TASK_ACTION = { installation: 'Install rollers', inspection: 'Inspect a roller', verify_event: 'Verify event' } as const;

const PILL = 'inline-flex h-6 shrink-0 items-center whitespace-nowrap rounded-[6px] border px-2 text-xs font-medium';
const INFO = 'border-status-info-border bg-status-info-tint text-status-info';
const GOOD = 'border-status-online-border bg-status-online-tint text-status-online';
const WARNING = 'border-status-warning-border bg-status-warning-tint text-status-warning';
const PLAIN = 'border-border bg-muted text-foreground';

const DUE_TONE = { late: WARNING, today: INFO, ahead: PLAIN, done: GOOD } as const;

/** When a task is due: "12 days late", "Today", "In 3 days". */
export function DuePill({ task, today }: { task: Pick<Task, 'dueDate' | 'status'>; today: string }) {
  const due = dueText(task, today);
  return <span className={cn(PILL, DUE_TONE[due.tone])}>{due.text}</span>;
}

const SENT_TONE: Record<SentTone, string> = { waiting: PLAIN, planned: INFO, done: GOOD, returned: WARNING, closed: 'border-status-offline-border bg-status-offline-tint text-status-offline' };

/** Where something a person sent stands now. */
export function SentPill({ status, tone }: { status: string; tone: SentTone }) {
  return <span className={cn(PILL, SENT_TONE[tone])}>{status}</span>;
}

/** Level of an AI risk area. The chance behind it needs a permission the Field role does not have. */
export function AreaLevel({ kind }: { kind: AiInsightKind }) {
  return <span className={cn(PILL, kind === 'high_risk_zone' ? 'border-severity-high bg-severity-high-tint text-severity-high' : 'border-severity-medium bg-severity-medium-tint text-severity-medium')}>{AREA_LEVEL_LABEL[kind]}</span>;
}

/** One line of a list on a field screen: an icon, two lines of text, a pill and the way in. `stack` puts a long pill under the text while the row is narrow. */
export function ListRow({ to, icon, iconClass, title, detail, trailing, stack }: { to: string | null; icon?: ReactNode; iconClass?: string; title: ReactNode; detail?: ReactNode; trailing?: ReactNode; stack?: boolean }) {
  const body = (
    <>
      {icon && <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-lg border border-border bg-muted text-foreground', iconClass)}>{icon}</span>}
      <span className={cn('flex min-w-0 flex-1', stack ? 'flex-col items-start gap-1.5 @md:flex-row @md:items-center @md:gap-3' : 'items-center gap-3')}>
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-sm font-medium text-foreground">{title}</span>
          {detail && <span className="line-clamp-2 text-xs text-muted-foreground">{detail}</span>}
        </span>
        {trailing}
      </span>
      {to && <ChevronRight className="size-4 shrink-0 text-muted-foreground" />}
    </>
  );
  const row = 'flex min-h-16 items-center gap-3 px-4 py-2.5';
  return to ? (
    <Link to={to} className={cn(row, 'hover:bg-muted focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary')}>
      {body}
    </Link>
  ) : (
    <div className={row}>{body}</div>
  );
}

/** A list of rows in one card. */
export function RowList({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="@container divide-y divide-border overflow-hidden rounded-xl border border-border bg-card shadow-xs">
      {children}
    </div>
  );
}

/** A task of the team: what to do, where, and when. */
export function TaskRow({ task, today }: { task: Task; today: string }) {
  const Icon = TASK_ICON[task.type];
  const where = placeName(task.place);
  return (
    <ListRow
      to={FIELD_PATHS.task(task.id)}
      icon={<Icon className="size-4" strokeWidth={1.5} />}
      title={TASK_ACTION[task.type]}
      detail={
        <>
          {where ? `${where} · ` : ''}
          <span className="font-mono">{task.code}</span>
        </>
      }
      trailing={<DuePill task={task} today={today} />}
    />
  );
}

/** Nothing to show, with what will fill it. */
export function EmptyNote({ icon, title, children }: { icon?: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border px-4 py-10 text-center">
      {icon}
      <p className="text-sm font-semibold text-foreground">{title}</p>
      {children && <p className="max-w-sm text-xs text-muted-foreground">{children}</p>}
    </div>
  );
}

/** Opens the maps app of the phone with the way to a place. */
export function DirectionsLink({ place, className, label = 'Directions' }: { place: { lat: number; lng: number }; className?: string; label?: string }) {
  return (
    <a
      href={directionsUrl(place)}
      target="_blank"
      rel="noreferrer"
      className={cn('inline-flex h-11 items-center justify-center gap-1.5 rounded-lg border border-border bg-card px-4 text-sm font-medium text-foreground hover:bg-muted focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary', className)}
    >
      <Navigation className="size-4" strokeWidth={1.5} />
      {label}
    </a>
  );
}

const PRIMARY = 'flex h-12 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-xs focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60';

/** The main action of a screen, fixed at the bottom where the thumb is, with what is still missing above it. */
export function ActionBar({ note, children }: { note?: ReactNode; children: ReactNode }) {
  return (
    <div className="sticky bottom-0 z-10 -mx-4 mt-auto border-t border-border bg-card px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 md:mx-0 md:rounded-t-xl md:border-x md:pb-4">
      {note && <p className="mb-2 text-xs text-muted-foreground">{note}</p>}
      <div className="flex gap-2">{children}</div>
    </div>
  );
}

export function PrimaryLink({ to, icon, children }: { to: string; icon?: ReactNode; children: ReactNode }) {
  return (
    <Link to={to} className={PRIMARY}>
      {icon}
      {children}
    </Link>
  );
}

export function SubmitButton({ saving, savingLabel, children, disabled }: { saving: boolean; savingLabel: string; children: ReactNode; disabled?: boolean }) {
  return (
    <button type="submit" disabled={saving || disabled} className={PRIMARY}>
      {saving ? savingLabel : children}
    </button>
  );
}

/** What a form shows after it was sent or kept for later: what happens now, and the next steps. */
export function SentScreen({ queued, title, children, actions }: { queued: boolean; title: string; children: ReactNode; actions: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col gap-4 animate-in fade-in duration-200">
      <div role="status" className="flex flex-1 flex-col items-center justify-center gap-3 px-2 py-10 text-center">
        <span className={cn('flex size-14 items-center justify-center rounded-full', queued ? 'bg-status-warning-tint text-status-warning' : 'bg-status-online-tint text-status-online')}>{queued ? <CloudOff className="size-6" strokeWidth={1.5} /> : <Check className="size-6" strokeWidth={2} />}</span>
        <h2 className="type-18 font-semibold text-foreground">{queued ? 'Saved on this device' : title}</h2>
        <div className="max-w-sm space-y-2 text-sm text-muted-foreground">{queued ? <p>You are offline. It is sent automatically when you are online again.</p> : children}</div>
      </div>
      <ActionBar>{actions}</ActionBar>
    </div>
  );
}

const SECONDARY = 'flex h-12 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg border border-border bg-card px-4 text-sm font-medium text-foreground hover:bg-muted focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary';

export function SecondaryLink({ to, icon, children, className }: { to: string; icon?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <Link to={to} className={cn(SECONDARY, className)}>
      {icon}
      {children}
    </Link>
  );
}

/** "Still needed: evidence, threat type." Tells what a form waits for before the person presses send. */
export const stillNeeded = (missing: string[]) => (missing.length ? `Still needed: ${missing.join(', ')}.` : undefined);

/** Label and value lines of a record. */
export function Facts({ rows }: { rows: ReadonlyArray<readonly [label: string, value: ReactNode] | null | undefined | false | ''> }) {
  return (
    <dl className="divide-y divide-border">
      {rows.map((row) =>
        row ? (
          <div key={row[0]} className="flex items-start justify-between gap-4 py-2.5 text-sm first:pt-0 last:pb-0">
            <dt className="shrink-0 text-muted-foreground">{row[0]}</dt>
            <dd className="min-w-0 break-words text-right text-foreground">{row[1]}</dd>
          </div>
        ) : null,
      )}
    </dl>
  );
}

/** Map with one pin, its name and the way there. */
export function PlaceCard({ place, title = 'Place', name }: { place: { lat: number; lng: number }; title?: string; /** Replaces the street name read from the map. */ name?: string }) {
  const paint = readImageryToken('--primary');
  const { lat, lng } = place;
  const marker = useMemo(() => ({ lat, lng, colour: paint }), [lat, lng, paint]);
  return (
    <section aria-label={title} className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
      <LineMap label={`${title} map`} lines={NO_LINES} fitKey={`${lat}:${lng}`} focus={{ lat, lng, zoom: 17 }} marker={marker} className="h-44 rounded-none border-0" />
      <div className="flex items-center gap-3 border-t border-border p-3 pl-4">
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 text-sm font-medium text-foreground">{name ?? placeName(place) ?? 'Pin on the map'}</p>
          <p className="truncate font-mono text-xs tabular-nums text-muted-foreground">{formatCoordinates(place)}</p>
        </div>
        <DirectionsLink place={place} className="shrink-0" />
      </div>
    </section>
  );
}
const NO_LINES: MapLine[] = [];

/** The second line of a cable, only when it says more than the first. */
export const cableDetail = (cable: { name?: string; code: string; spanLabel?: string | null }) => {
  const detail = cable.name || cable.code;
  return detail === (cable.spanLabel ?? cable.code) ? undefined : detail;
};

/** How many cables the picker offers: the nearest one and two beside it. */
const CABLE_ROWS = 3;

/**
 * Picks a distribution cable near a place. The nearest one is chosen for the person; a tap on the map
 * or on one of the other rows changes it. Shows codes only: the length of a cable is not known.
 */
export function CablePicker({ siteId, place, value, onChange }: { siteId: string; place: { lat: number; lng: number } | null; value: string | null; onChange: (cableId: string, point: { lat: number; lng: number }) => void }) {
  const { cables } = useAssetsSnapshot();
  const { getSite } = useSites();
  const colour = useCategories().getCategory(PROTECTION_CABLE_CODE)?.colour;
  const site = getSite(siteId);
  const centreLat = place?.lat ?? site?.lat ?? null;
  const centreLng = place?.lng ?? site?.lng ?? null;
  const centre = useMemo(() => (centreLat === null || centreLng === null ? null : { lat: centreLat, lng: centreLng }), [centreLat, centreLng]);

  const near = useMemo(() => {
    if (!centre) return [];
    return cables
      .filter((cable) => !cable.deleted && cable.siteId === siteId && cable.categoryCode === PROTECTION_CABLE_CODE)
      .map((cable) => {
        const home = getSite(cable.homeSiteId) ?? getSite(cable.siteId);
        const line = home ? cableLine(cable, home) : [];
        return { cable, line, point: line.length ? closestOnLine(line, centre) : null };
      })
      .filter((item): item is typeof item & { point: NonNullable<typeof item.point> } => Boolean(item.point))
      .sort((a, b) => a.point.metres - b.point.metres);
  }, [cables, siteId, getSite, centre]);

  const nearest = place && near[0] && near[0].point.metres <= FIELD_CFG.cableReachM ? near[0] : null;
  const choose = useRef(onChange);
  useEffect(() => {
    choose.current = onChange;
  });
  useEffect(() => {
    if (!value && nearest) choose.current(nearest.cable.id, { lat: nearest.point.lat, lng: nearest.point.lng });
  }, [value, nearest]);

  const first = near.slice(0, CABLE_ROWS);
  const chosen = near.find((item) => item.cable.id === value);
  const shown = chosen && !first.includes(chosen) ? [chosen, ...first.slice(0, CABLE_ROWS - 1)] : first;
  const paint = readImageryCategoryColour(colour);
  const lines = useMemo(() => near.slice(0, 40).map((item) => ({ id: item.cable.id, points: item.line, colour: paint, width: item.cable.id === value ? 6 : 2.5 })), [near, paint, value]);
  const pin = readImageryToken('--primary');
  const marker = useMemo(() => (place ? { lat: place.lat, lng: place.lng, colour: pin } : null), [place, pin]);
  const pick = (id: string, point?: { lat: number; lng: number }) => {
    const item = near.find((entry) => entry.cable.id === id);
    if (item) onChange(id, point ?? { lat: item.point.lat, lng: item.point.lng });
  };

  if (!centre) return <p className="text-xs text-muted-foreground">This site has no centre point yet.</p>;
  return (
    <div className="space-y-2">
      <LineMap label="Cable map" lines={lines} fitKey={`${centre.lat.toFixed(4)}:${centre.lng.toFixed(4)}`} focus={{ ...centre, zoom: 17 }} marker={marker} onPickLine={(ids, point) => ids[0] && pick(ids[0], point)} className="h-44 rounded-lg" />
      {!nearest && place && <p className="text-xs text-status-warning">No cable is drawn near this place. Leave it open, or choose one on the map.</p>}
      <div role="radiogroup" aria-label="Cable" className="divide-y divide-border overflow-hidden rounded-lg border border-border">
        {shown.map((item) => (
          <ChoiceRow
            key={item.cable.id}
            active={item.cable.id === value}
            onChoose={() => pick(item.cable.id)}
            title={<span className="font-mono">{item.cable.spanLabel ?? item.cable.code}</span>}
            detail={cableDetail(item.cable)}
            trailing={nearest === item ? <span className={cn(PILL, PLAIN)}>Nearest</span> : undefined}
          />
        ))}
        {!shown.length && <p className="px-3 py-4 text-center text-xs text-muted-foreground">No cables at this site.</p>}
      </div>
    </div>
  );
}

/** One choice of a list on a field form. */
export function ChoiceRow({ active, onChoose, title, detail, trailing }: { active: boolean; onChoose: () => void; title: ReactNode; detail?: ReactNode; trailing?: ReactNode }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      onClick={onChoose}
      className={cn('flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left hover:bg-muted focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary', active && 'bg-muted')}
    >
      <span aria-hidden="true" className={cn('flex size-5 shrink-0 items-center justify-center rounded-full border', active ? 'border-primary bg-primary text-primary-foreground' : 'border-input')}>
        {active && <Check className="size-3" strokeWidth={2.5} />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-foreground">{title}</span>
        {detail && <span className="block truncate text-xs text-muted-foreground">{detail}</span>}
      </span>
      {trailing}
    </button>
  );
}

/** Search box of a field list. */
export function FieldSearch({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (value: string) => void; placeholder: string }) {
  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" strokeWidth={1.5} />
      <input type="search" aria-label={label} placeholder={placeholder} value={value} onChange={(event) => onChange(event.target.value)} className={cn(FIELD_INPUT, 'pl-9')} />
    </div>
  );
}

/** A whole number with large minus and plus buttons. */
export function Stepper({ id, value, onChange, min, max, noun }: { id: string; value: number | null; onChange: (value: number | null) => void; min: number; max: number; noun: string }) {
  const step = (delta: number) => onChange(Math.min(max, Math.max(min, (value ?? min) + delta)));
  return (
    <div className="flex w-full max-w-60 items-center gap-2">
      <Button type="button" variant="outline" size="icon" aria-label={`One ${noun} less`} disabled={value !== null && value <= min} onClick={() => step(-1)} className="size-12 shrink-0">
        <Minus className="size-4" />
      </Button>
      <input
        id={id}
        inputMode="numeric"
        value={value ?? ''}
        onChange={(event) => {
          const digits = event.target.value.replace(/\D/g, '');
          onChange(digits ? Math.min(max, Number(digits)) : null);
        }}
        className={cn(FIELD_INPUT, 'h-12 min-w-0 text-center font-mono tabular-nums')}
      />
      <Button type="button" variant="outline" size="icon" aria-label={`One ${noun} more`} disabled={value !== null && value >= max} onClick={() => step(1)} className="size-12 shrink-0">
        <Plus className="size-4" />
      </Button>
    </div>
  );
}

export const FIELD_INPUT = 'h-11 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-hidden focus:ring-1 focus:ring-primary';
export const FIELD_TEXTAREA = 'w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-hidden focus:ring-1 focus:ring-primary';
