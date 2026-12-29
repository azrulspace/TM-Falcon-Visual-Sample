import { useRef, useState } from 'react';
import { AlertCircle, Camera, Images, Video, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { MANUAL_EVENT_CFG } from '@/features/manualEvents/config';
import { evidenceError } from '@/features/manualEvents/rules';
import type { EvidenceFile } from '@/features/manualEvents/types';
import { readPhoto } from '@/lib/readPhoto';
import { FIELD_CFG, FIELD_MESSAGES } from './config';
import { photoFile, useHasCamera } from './media';

const PHOTO_TYPES = 'image/jpeg,image/png';
const VIDEO_TYPES = MANUAL_EVENT_CFG.fieldVideoTypes.join(',');
const ADD = 'flex flex-1 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border-strong bg-muted text-sm font-medium text-foreground hover:bg-card focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary disabled:opacity-60';

export interface Evidence {
  photo: EvidenceFile | null;
  video: EvidenceFile | null;
}

export const NO_EVIDENCE: Evidence = { photo: null, video: null };

/**
 * Evidence of a field report: a photo, a video, or both, from the camera or the gallery. The photo is
 * resized and kept in this browser; the video stays in this page until it is sent.
 */
export function EvidenceCapture({ value, onChange }: { value: Evidence; onChange: (value: Evidence) => void }) {
  const photoInput = useRef<HTMLInputElement>(null);
  const videoInput = useRef<HTMLInputElement>(null);
  const galleryInput = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const camera = useHasCamera();

  const pick = async (files: FileList | null) => {
    setError(null);
    const next = { ...value };
    for (const file of files ?? []) {
      const isVideo = file.type.startsWith('video/');
      const problem = isVideo ? evidenceError('video', file, true) : PHOTO_TYPES.split(',').includes(file.type) ? undefined : FIELD_MESSAGES.photoType;
      if (problem) {
        setError(problem);
        continue;
      }
      if (isVideo) {
        if (next.video?.url) URL.revokeObjectURL(next.video.url);
        next.video = { name: file.name, type: file.type, size: file.size, url: URL.createObjectURL(file) };
        continue;
      }
      setReading(true);
      const url = await readPhoto(file, FIELD_CFG.photoMaxSide);
      setReading(false);
      if (url) next.photo = photoFile(url, file.name || undefined);
      else setError(FIELD_MESSAGES.photoUnreadable);
    }
    onChange(next);
  };
  const removeVideo = () => {
    if (value.video?.url) URL.revokeObjectURL(value.video.url);
    onChange({ ...value, video: null });
  };
  const input = (ref: React.RefObject<HTMLInputElement | null>, label: string, accept: string, capture: boolean) => (
    <input
      ref={ref}
      type="file"
      accept={accept}
      {...(capture ? { capture: 'environment' as const } : { multiple: true })}
      className="sr-only"
      aria-label={label}
      tabIndex={-1}
      onChange={(event) => {
        void pick(event.target.files).then(() => {
          if (ref.current) ref.current.value = '';
        });
      }}
    />
  );
  const remove = (label: string, onRemove: () => void) => (
    <Button type="button" size="icon" variant="outline" aria-label={label} onClick={onRemove} className="absolute right-1.5 top-1.5 size-11 bg-card">
      <X className="size-4" />
    </Button>
  );

  return (
    <div
      className="space-y-2"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        void pick(event.dataTransfer.files);
      }}
    >
      {input(photoInput, 'Take photo', PHOTO_TYPES, camera)}
      {input(videoInput, 'Record video', VIDEO_TYPES, camera)}
      {input(galleryInput, 'Choose from gallery', `${PHOTO_TYPES},${VIDEO_TYPES}`, false)}
      <div className="grid grid-cols-2 gap-3">
        {value.photo?.url ? (
          <div className="relative h-32 overflow-hidden rounded-lg border border-border bg-muted">
            <img src={value.photo.url} alt="Evidence" className="size-full object-cover" />
            {remove('Remove photo', () => onChange({ ...value, photo: null }))}
          </div>
        ) : (
          <button type="button" onClick={() => photoInput.current?.click()} disabled={reading} className={`${ADD} h-32`}>
            <Camera className="size-6 text-muted-foreground" strokeWidth={1.5} />
            {reading ? 'Reading photo...' : camera ? 'Take photo' : 'Choose photo'}
          </button>
        )}
        {value.video?.url ? (
          <div className="relative h-32 overflow-hidden rounded-lg border border-border bg-muted">
            <video src={value.video.url} controls playsInline aria-label="Evidence video" className="size-full object-contain" />
            {remove('Remove video', removeVideo)}
          </div>
        ) : (
          <button type="button" onClick={() => videoInput.current?.click()} className={`${ADD} h-32`}>
            <Video className="size-6 text-muted-foreground" strokeWidth={1.5} />
            {camera ? 'Record video' : 'Choose video'}
          </button>
        )}
      </div>
      {camera && (!value.photo || !value.video) && (
        <Button type="button" variant="outline" onClick={() => galleryInput.current?.click()} className="h-11 w-full gap-1.5 text-sm">
          <Images className="size-4" strokeWidth={1.5} />
          Choose from gallery
        </Button>
      )}
      {error && (
        <p role="alert" className="flex items-center gap-1.5 text-xs text-destructive">
          <AlertCircle className="size-3.5 shrink-0" />
          {error}
        </p>
      )}
    </div>
  );
}
