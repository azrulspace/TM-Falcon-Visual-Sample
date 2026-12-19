/**
 * Building blocks of the field screens: cards, chips, photo capture, the request tracker, task rows
 * and the cable span picker. Touch first: every control is at least 44 px high.
 */
import { useId, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Camera, Check, ChevronRight, ClipboardCheck, CloudOff, Hammer, ImagePlus, MapPin, ScanEye, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PROTECTION_CABLE_CODE } from '@/features/assets/config';
import { cableLine, closestOnLine } from '@/features/assets/geometry';
import { useAssetsSnapshot, useCategories } from '@/features/assets/hooks';
import { LineMap } from '@/features/assets/LineMap';
import { readImageryCategoryColour } from '@/features/assets/palette';
import type { RequestStage } from '@/features/preventive/types';
import { useSites } from '@/features/sites/hooks';
import { formatDistance } from '@/lib/geo';
import { readPhoto } from '@/lib/readPhoto';
import { cn } from '@/lib/utils';
import { FIELD_CFG, FIELD_MESSAGES } from './config';
import { taskLink, trackerStep } from './paths';
import type { Task } from './types';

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
        <span className="font-semibold">{FIELD_MESSAGES.pendingSync}.</span> {what} disimpan di perangkat ini dan dikirim otomatis saat online.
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
              'inline-flex h-11 items-center gap-1.5 rounded-lg border px-3.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary',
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
    if (!url) setError('Foto tidak bisa dibaca. Coba ambil lagi.');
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
            <Button type="button" size="icon" variant="outline" aria-label={`Ganti ${label.toLowerCase()}`} onClick={() => input.current?.click()} className="size-11 bg-card">
              <Camera className="size-4" />
            </Button>
            <Button type="button" size="icon" variant="outline" aria-label={`Hapus ${label.toLowerCase()}`} onClick={() => onChange(null)} className="size-11 bg-card">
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
            'flex w-full flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-border-strong bg-muted text-sm font-medium text-foreground hover:bg-card focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary',
            compact ? 'h-24' : 'h-36',
          )}
        >
          {compact ? <ImagePlus className="size-5 text-muted-foreground" /> : <Camera className="size-6 text-muted-foreground" />}
          {reading ? 'Membaca foto...' : label}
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

const STEPS = ['Diajukan', 'Disetujui', 'Dijadwalkan', 'Terpasang'] as const;


/** The four steps of an installation request. A rejected request stops at the second step. */
export function RequestTracker({ stage }: { stage: RequestStage | null }) {
  const reached = trackerStep(stage);
  const rejected = stage === 'Rejected';
  return (
    <ol aria-label="Status request" className="grid grid-cols-4 gap-1.5">
      {STEPS.map((label, index) => {
        const step = index + 1;
        const done = step <= reached || (rejected && step === 1);
        const failed = rejected && step === 2;
        return (
          <li key={label} aria-current={step === reached + 1 && !rejected ? 'step' : undefined} className="flex flex-col gap-1.5">
            <span className={cn('h-1.5 rounded-full', failed ? 'bg-status-offline' : done ? 'bg-primary' : 'bg-muted')} />
            <span className={cn('text-xs', done || failed ? 'font-semibold text-foreground' : 'text-muted-foreground')}>{failed ? 'Ditolak' : label}</span>
          </li>
        );
      })}
    </ol>
  );
}

const TASK_ICON = { installation: Hammer, inspection: ClipboardCheck, verify_event: ScanEye } as const;
const TASK_LABEL = { installation: 'Installation', inspection: 'Inspection', verify_event: 'Verify event' } as const;
const STATUS_LABEL = { todo: 'To do', in_progress: 'In progress', done: 'Done' } as const;
const STATUS_TONE = {
  todo: 'border-border bg-muted text-muted-foreground',
  in_progress: 'border-status-info-border bg-status-info-tint text-status-info',
  done: 'border-status-online-border bg-status-online-tint text-status-online',
} as const;

export function TaskStatusPill({ status }: { status: Task['status'] }) {
  return <span className={cn('inline-flex h-6 shrink-0 items-center rounded-[6px] border px-2 text-xs font-medium', STATUS_TONE[status])}>{STATUS_LABEL[status]}</span>;
}


export function TaskRow({ task, spanLabel }: { task: Task; spanLabel?: string | null }) {
  const Icon = TASK_ICON[task.type];
  const to = taskLink(task);
  const body = (
    <>
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-border bg-muted text-foreground">
        <Icon className="size-4" strokeWidth={1.5} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-foreground">{task.title}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {TASK_LABEL[task.type]} · <span className="font-mono tabular-nums">{task.dueDate}</span>
          {spanLabel ? <> · span <span className="font-mono">{spanLabel}</span></> : null}
        </span>
      </span>
      <TaskStatusPill status={task.status} />
      {to && <ChevronRight className="size-4 shrink-0 text-muted-foreground" />}
    </>
  );
  const row = 'flex min-h-14 items-center gap-3 px-3 py-2';
  return to ? (
    <Link to={to} className={cn(row, 'hover:bg-muted focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary')}>
      {body}
    </Link>
  ) : (
    <div className={row}>{body}</div>
  );
}

/** Spans in the list of the picker. */
const SPAN_ROWS = 6;

/**
 * Picks a distribution cable span: a small map with the spans near the place and the nearest ones as
 * a list, for a screen without a steady hand on the map.
 */
export function SpanPicker({
  siteId,
  place,
  value,
  onChange,
  label = 'Cable span',
}: {
  siteId: string;
  place: { lat: number; lng: number } | null;
  value: string | null;
  onChange: (cableId: string, point: { lat: number; lng: number }) => void;
  label?: string;
}) {
  const { cables } = useAssetsSnapshot();
  const { getSite } = useSites();
  const colour = useCategories().getCategory(PROTECTION_CABLE_CODE)?.colour;
  const site = getSite(siteId);
  const centreLat = place?.lat ?? site?.lat ?? null;
  const centreLng = place?.lng ?? site?.lng ?? null;
  const centre = useMemo(() => (centreLat === null || centreLng === null ? null : { lat: centreLat, lng: centreLng }), [centreLat, centreLng]);

  const spans = useMemo(() => {
    if (!centre) return [];
    return cables
      .filter((cable) => !cable.deleted && cable.siteId === siteId && cable.categoryCode === PROTECTION_CABLE_CODE)
      .map((cable) => {
        const home = getSite(cable.homeSiteId) ?? getSite(cable.siteId);
        const line = home ? cableLine(cable, home) : [];
        const near = line.length ? closestOnLine(line, centre) : null;
        return { cable, line, near };
      })
      .filter((item): item is typeof item & { near: NonNullable<typeof item.near> } => Boolean(item.near))
      .sort((a, b) => a.near.metres - b.near.metres);
  }, [cables, siteId, getSite, centre]);

  const nearest = spans.slice(0, SPAN_ROWS);
  const chosen = spans.find((item) => item.cable.id === value);
  const shown = chosen && !nearest.includes(chosen) ? [chosen, ...nearest.slice(0, SPAN_ROWS - 1)] : nearest;
  const paint = readImageryCategoryColour(colour);
  const lines = useMemo(
    () => spans.slice(0, 40).map((item) => ({ id: item.cable.id, points: item.line, colour: paint, width: item.cable.id === value ? 5 : 2.5 })),
    [spans, paint, value],
  );
  const pick = (id: string, point?: { lat: number; lng: number }) => {
    const item = spans.find((entry) => entry.cable.id === id);
    if (item) onChange(id, point ?? { lat: item.near.lat, lng: item.near.lng });
  };

  if (!centre) return <p className="text-xs text-muted-foreground">Site belum punya titik tengah.</p>;
  return (
    <div className="space-y-2">
      <LineMap
        label={`Peta ${label.toLowerCase()}`}
        lines={lines}
        fitKey={`${centre.lat.toFixed(4)}:${centre.lng.toFixed(4)}`}
        focus={{ ...centre, zoom: 16 }}
        marker={place ? { ...place, colour: paint } : null}
        onPickLine={(ids, point) => ids[0] && pick(ids[0], point)}
        className="h-48 rounded-lg"
      />
      <div role="radiogroup" aria-label={label} className="divide-y divide-border overflow-hidden rounded-lg border border-border">
        {shown.map((item) => {
          const active = item.cable.id === value;
          return (
            <button
              key={item.cable.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => pick(item.cable.id)}
              className={cn('flex min-h-11 w-full items-center gap-3 px-3 py-2 text-left hover:bg-muted focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary', active && 'bg-muted')}
            >
              <MapPin className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.5} />
              <span className="min-w-0 flex-1">
                <span className="block font-mono text-sm text-foreground">{item.cable.spanLabel ?? item.cable.code}</span>
                <span className="block truncate text-xs text-muted-foreground">{item.cable.name || item.cable.code}</span>
              </span>
              <span className="shrink-0 font-mono text-xs tabular-nums text-muted-foreground">{formatDistance(item.near.metres)}</span>
              {active && <Check className="size-4 shrink-0 text-foreground" strokeWidth={1.5} />}
            </button>
          );
        })}
        {!shown.length && <p className="px-3 py-4 text-center text-xs text-muted-foreground">Tidak ada cable span di site ini.</p>}
      </div>
    </div>
  );
}
