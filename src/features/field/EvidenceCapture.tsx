import { useRef, useState } from 'react';
import { AlertCircle, Camera, Images, RotateCcw, Video, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { MANUAL_EVENT_CFG } from '@/features/manualEvents/config';
import { evidenceError } from '@/features/manualEvents/rules';
import type { EvidenceFile } from '@/features/manualEvents/types';
import { readPhoto } from '@/lib/readPhoto';
import { cn } from '@/lib/utils';
import { FIELD_CFG, FIELD_MESSAGES } from './config';
import { photoFile, useHasCamera } from './media';

const PHOTO_TYPES = 'image/jpeg,image/png';
const VIDEO_TYPES = MANUAL_EVENT_CFG.fieldVideoTypes.join(',');
const SMALL = 'h-11 gap-1.5 px-4 text-sm font-semibold';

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
  const input = (ref: React.RefObject<HTMLInputElement | null>, label: string, accept: string, camera: boolean) => (
    <input
      ref={ref}
      type="file"
      accept={accept}
      {...(camera ? { capture: 'environment' as const } : { multiple: true })}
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
  const camera = useHasCamera();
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
      {input(photoInput, 'Take photo', PHOTO_TYPES, true)}
      {input(videoInput, 'Record video', VIDEO_TYPES, true)}
      {input(galleryInput, 'Choose a photo or video', `${PHOTO_TYPES},${VIDEO_TYPES}`, false)}
      <div className={cn('relative -mx-4 h-72 overflow-hidden bg-muted md:-mx-6 md:h-96', value.photo?.url && value.video?.url && 'grid grid-cols-2 gap-1')}>
        {value.photo?.url && (
          <div className="relative size-full">
            <img src={value.photo.url} alt="What you report" className="size-full object-cover" />
            {remove('Remove photo', () => onChange({ ...value, photo: null }))}
          </div>
        )}
        {value.video?.url && (
          <div className="relative size-full">
            <video src={value.video.url} controls playsInline aria-label="Video of what you report" className="size-full object-contain" />
            {remove('Remove video', removeVideo)}
          </div>
        )}
        {!value.photo?.url && !value.video?.url && (
          <button type="button" onClick={() => (camera ? photoInput : galleryInput).current?.click()} disabled={reading} className="flex size-full flex-col items-center justify-center gap-1 text-foreground hover:bg-card focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
            <Camera className="mb-1 size-10" strokeWidth={1.5} />
            <span className="type-20 font-bold">{reading ? 'Reading photo...' : camera ? 'Take photo' : 'Choose a photo or video'}</span>
            <span className="text-sm text-muted-foreground">{camera ? 'Show the cable or the animal' : 'Or drop a file here'}</span>
          </button>
        )}
      </div>
      <div className="flex flex-wrap gap-2 pt-1">
        {camera && value.photo && (
          <Button type="button" variant="outline" onClick={() => photoInput.current?.click()} className={SMALL}>
            <RotateCcw className="size-4" />
            Retake
          </Button>
        )}
        {camera && !value.video && (
          <Button type="button" variant="outline" onClick={() => videoInput.current?.click()} className={SMALL}>
            <Video className="size-4" />
            {value.photo ? 'Add video' : 'Record video'}
          </Button>
        )}
        {(camera ? !value.photo || !value.video : value.photo || value.video) && (
          <Button type="button" variant="outline" onClick={() => galleryInput.current?.click()} className={SMALL}>
            <Images className="size-4" />
            {camera ? 'Gallery' : 'Choose another file'}
          </Button>
        )}
      </div>
      {error && (
        <p role="alert" className="flex items-center gap-1.5 text-sm text-destructive">
          <AlertCircle className="size-3.5 shrink-0" />
          {error}
        </p>
      )}
    </div>
  );
}
