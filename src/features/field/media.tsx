/** Photos of the field app: the camera button, and the picture that shows what a job is about. */
import { useMemo, useState, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import { Camera, ImageOff, Images } from 'lucide-react';
import { useEvents } from '@/contexts/EventsContext';
import { LineMap, type MapLine } from '@/features/assets/LineMap';
import { readImageryToken } from '@/features/assets/palette';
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

const wideScreen = '(min-width: 1024px)';
const watchWide = (listener: () => void) => {
  const query = window.matchMedia(wideScreen);
  query.addEventListener('change', listener);
  return () => query.removeEventListener('change', listener);
};

/** True where the job list stays beside the work: a tablet on its side or a laptop. */
export const useWideField = () => useSyncExternalStore(watchWide, () => window.matchMedia(wideScreen).matches);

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
        <span role="alert" className={cn('absolute inset-x-2 rounded-lg border border-status-offline-border bg-card px-3 py-2 text-center text-sm font-medium text-destructive', errorClass)}>
          {error}
        </span>
      )}
    </label>
  );
}

/** A photo as the evidence file of a report. */
export const photoFile = (url: string, name = 'photo.jpg'): EvidenceFile => ({ name, type: 'image/jpeg', size: Math.round((url.length * 3) / 4), url });

const TILE_BUTTON = 'flex h-11 items-center justify-center gap-1.5 rounded-lg border border-border-strong bg-card px-3 text-sm font-semibold text-foreground hover:bg-muted';

/**
 * One photo of a job: empty it offers the camera and the gallery, filled it shows the photo and the same
 * two ways to replace it. A laptop has the file window only. `name` says which photo: "Before photo".
 */
export function PhotoTile({ name, hint, value, onPhoto, className }: { name: string; hint?: string; value: string | null; onPhoto: (url: string) => void; className?: string }) {
  const camera = useHasCamera();
  const lower = name.toLowerCase();
  const button = (gallery: boolean, icon: ReactNode, text: string, label: string, look: string) => (
    <PhotoButton label={label} gallery={gallery} onPhoto={onPhoto} className={cn(TILE_BUTTON, look)} errorClass="bottom-full mb-2">
      {icon}
      {text}
    </PhotoButton>
  );
  if (value)
    return (
      <div className={cn('relative overflow-hidden rounded-xl border border-border-strong bg-muted', className)}>
        <img src={value} alt={name} className="absolute inset-0 size-full object-cover" />
        <span className="absolute left-2 top-2 rounded-lg bg-card px-2 py-1 text-sm font-semibold text-foreground">{name}</span>
        <div className="absolute inset-x-2 bottom-2 flex justify-end gap-2">
          {camera && button(false, <Camera className="size-5" />, '', `Take ${lower} again`, 'w-11 px-0')}
          {button(true, <Images className="size-5" />, camera ? '' : 'Change', `Choose another ${lower}`, camera ? 'w-11 px-0' : '')}
        </div>
      </div>
    );
  return (
    <div className={cn('flex flex-col justify-between gap-2 rounded-xl border-2 border-dashed border-border-strong bg-card p-2', className)}>
      <div className="px-1 pt-1">
        <p className="type-16 font-semibold text-foreground">{name}</p>
        {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
      </div>
      <div className="flex flex-col gap-2">
        {camera && button(false, <Camera className="size-5" />, 'Take photo', `Take ${lower}`, '')}
        {button(true, <Images className="size-5" />, camera ? 'Gallery' : 'Choose photo', camera ? `${name} from gallery` : `Choose ${lower}`, '')}
      </div>
    </div>
  );
}

/** Short text on a photo. */
export function PhotoCaption({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn('absolute bottom-3 left-3 flex items-center gap-1.5 rounded-lg bg-card px-2.5 py-1.5 text-sm font-semibold text-foreground', className)}>{children}</span>;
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

/** The picture of a job over its frame, with its caption. Without signal it may not load; the frame then stays calm. */
export function JobImage({ photo, alt }: { photo: JobPicture; alt: string }) {
  const [failed, setFailed] = useState(false);
  if (failed)
    return (
      <span className="absolute inset-0 flex flex-col items-center justify-center gap-1 text-sm text-muted-foreground">
        <ImageOff className="size-6" strokeWidth={1.5} />
        Photo shows when there is signal
      </span>
    );
  return (
    <>
      <img src={photo.src} alt={alt} onError={() => setFailed(true)} className="absolute inset-0 size-full object-cover" />
      <PhotoCaption>{photo.caption}</PhotoCaption>
    </>
  );
}

const NONE: MapLine[] = [];

/** The exact place of a job: one pin, and its cable when it is known. */
export function PlaceMap({ place, lines = NONE, className }: { place: { lat: number; lng: number }; lines?: MapLine[]; className?: string }) {
  const { lat, lng } = place;
  const paint = readImageryToken('--primary');
  const marker = useMemo(() => ({ lat, lng, colour: paint }), [lat, lng, paint]);
  return <LineMap label="Place of the job" lines={lines} fitKey={`${lat}:${lng}`} focus={{ lat, lng, zoom: 17 }} marker={marker} className={cn('rounded-none border-0', className)} />;
}
