/** Photos of the field app: the camera button, and the picture that shows what a job is about. */
import { useMemo, useState, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import { Camera, Images, X } from 'lucide-react';
import { useEvents } from '@/contexts/EventsContext';
import { useDeterrent, useRollers } from '@/features/deterrent/store';
import type { EvidenceFile } from '@/features/manualEvents/types';
import { usePreventive } from '@/features/preventive/store';
import { calendarDate } from '@/features/threats/calendarDate';
import { readPhoto } from '@/lib/readPhoto';
import { cn } from '@/lib/utils';
import { FIELD_CFG, FIELD_MESSAGES, SAMPLE_EVENT_PHOTO, SHARED_SNAPSHOT } from './config';
import type { Task } from './types';

const touch = '(pointer: coarse)';
const watchTouch = (listener: () => void) => {
  const query = window.matchMedia(touch);
  query.addEventListener('change', listener);
  return () => query.removeEventListener('change', listener);
};

/** True on a phone or a tablet, where "take a photo" opens the camera. A laptop chooses a file. */
export const useHasCamera = () => useSyncExternalStore(watchTouch, () => window.matchMedia(touch).matches);

const PHOTO_TYPES = ['image/jpeg', 'image/png'];

/** Reads a chosen or dropped photo, with the message to show when it cannot be used. */
export async function takePhoto(file: File): Promise<{ url: string } | { error: string }> {
  if (!PHOTO_TYPES.includes(file.type)) return { error: FIELD_MESSAGES.photoType };
  const url = await readPhoto(file, FIELD_CFG.photoMaxSide);
  return url ? { url } : { error: FIELD_MESSAGES.photoUnreadable };
}

/** A large area or button that opens the camera (or the file window on a laptop, which also takes a dropped file). */
export function PhotoButton({ label, onPhoto, className, errorClass = 'bottom-2', gallery = false, children }: { label: string; onPhoto: (url: string) => void; className?: string; /** Where the error shows. A button is too low to hold it. */ errorClass?: string; /** Always choose a saved photo, also on a phone. */ gallery?: boolean; children: ReactNode }) {
  const camera = useHasCamera() && !gallery;
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pick = async (file: File | undefined) => {
    if (!file) return;
    setReading(true);
    const result = await takePhoto(file);
    setReading(false);
    setError('error' in result ? result.error : null);
    if ('url' in result) onPhoto(result.url);
  };
  return (
    <label
      className={cn('relative cursor-pointer focus-within:ring-2 focus-within:ring-ring', className)}
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        void pick(event.dataTransfer.files[0]);
      }}
    >
      <input
        type="file"
        accept={PHOTO_TYPES.join(',')}
        {...(camera && { capture: 'environment' as const })}
        aria-label={label}
        disabled={reading}
        className="sr-only"
        onChange={(event) => {
          void pick(event.target.files?.[0]);
          event.target.value = '';
        }}
      />
      {reading ? <span>Reading photo...</span> : children}
      {error && (
        <span role="alert" className={cn('absolute inset-x-2 z-10 rounded-lg border border-status-offline-border bg-card px-2 py-1.5 text-center text-xs font-medium text-destructive', errorClass)}>
          {error}
        </span>
      )}
    </label>
  );
}

/** A photo as the evidence file of a report. */
export const photoFile = (url: string, name = 'photo.jpg'): EvidenceFile => ({ name, type: 'image/jpeg', size: Math.round((url.length * 3) / 4), url });

/**
 * One photo of a form. Empty it takes a photo, with the gallery below it; filled it shows the photo with
 * Replace and Remove. A laptop has the file window only, which also takes a dropped file.
 */
export function PhotoTile({ label, value, onChange }: { label: string; value: string | null; onChange: (url: string | null) => void }) {
  const camera = useHasCamera();
  const lower = label.toLowerCase();
  const icon = 'flex size-11 items-center justify-center rounded-lg border border-border bg-card text-foreground hover:bg-muted focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary';
  if (value)
    return (
      <div className="relative h-36 overflow-hidden rounded-lg border border-border bg-muted">
        <img src={value} alt={label} className="size-full object-cover" />
        <span aria-hidden="true" className="absolute bottom-1.5 left-1.5 rounded-md border border-border bg-card px-2 py-0.5 text-xs font-medium text-foreground">
          {label}
        </span>
        <div className="absolute right-1.5 top-1.5 flex gap-1.5">
          <PhotoButton label={`Replace ${lower}`} onPhoto={onChange} className={icon} errorClass="right-0 left-auto top-full mt-1 w-40">
            <Camera className="size-4" />
          </PhotoButton>
          <button type="button" aria-label={`Remove ${lower}`} onClick={() => onChange(null)} className={icon}>
            <X className="size-4" />
          </button>
        </div>
      </div>
    );
  return (
    <div className="space-y-2">
      <PhotoButton label={label} onPhoto={onChange} className={cn('flex w-full flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-border-strong bg-muted px-2 text-center text-sm font-medium text-foreground hover:bg-card', camera ? 'h-24' : 'h-36')}>
        <Camera className="size-5 text-muted-foreground" strokeWidth={1.5} />
        {label}
      </PhotoButton>
      {camera && (
        <PhotoButton label={`${label} from gallery`} gallery onPhoto={onChange} className="flex h-11 w-full items-center justify-center gap-1.5 rounded-lg border border-border bg-card text-sm font-medium text-foreground hover:bg-muted" errorClass="top-full mt-1">
          <Images className="size-4" strokeWidth={1.5} />
          Gallery
        </PhotoButton>
      )}
    </div>
  );
}

export interface JobPicture {
  src: string;
  caption: string;
}

/**
 * The photo that shows why a job exists: the evidence of its event, or the last photo of the roller.
 * The staging events share one parking camera picture, so an animal event shows the sample photo of the
 * prototype instead and says that it is a sample.
 */
export function useJobPhoto(task: Pick<Task, 'type' | 'sourceId' | 'code'> | null | undefined): JobPicture | null {
  const { events } = useEvents();
  const { requests } = usePreventive();
  const { inspections } = useDeterrent();
  const rollers = useRollers();
  return useMemo(() => {
    if (!task) return null;
    if (task.type === 'installation') {
      const asked = requests.find((item) => item.id === task.sourceId)?.event;
      const event = events.find((item) => item.id === asked?.id);
      if (!event) return null;
      const seen = `Seen on ${calendarDate(event.captured.slice(0, 10))}`;
      const own = event.manualEvidence?.photo?.url ?? event.snapshots[0];
      if (own && own !== SHARED_SNAPSHOT) return { src: own, caption: seen };
      return { src: SAMPLE_EVENT_PHOTO, caption: 'Sample photo' };
    }
    const code = rollers.find((row) => row.key === inspections.find((item) => item.id === task.sourceId)?.rollerKey)?.code;
    const photo = code && requests.find((item) => (item.record?.rollerCodes ?? [item.record?.rollerCode]).includes(code))?.record?.photosAfter?.[0];
    return photo ? { src: photo, caption: 'After installation' } : null;
  }, [task, events, requests, inspections, rollers]);
}
