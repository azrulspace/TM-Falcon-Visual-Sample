import { useId, useRef } from 'react';
import { Film, ImageIcon, Trash2, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { EvidenceFile } from './types';

const PHOTO_MAX_EDGE = 1600;

/** Reads a photo into a resized JPEG data URL, so it can be kept in this browser. */
async function readPhoto(file: File): Promise<string | null> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, PHOTO_MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.82);
  } catch {
    return null;
  }
}

const sizeText = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

/**
 * One evidence slot of the Create event form (TFV 358 FR 18): a photo (JPG or PNG, up to 10 MB)
 * or a video (MP4, up to 100 MB). The file is checked on save; a wrong file shows its error.
 */
export function EvidencePicker({ kind, value, error, onChange }: { kind: 'photo' | 'video'; value: EvidenceFile | null; error?: string; onChange: (file: EvidenceFile | null) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const id = useId();
  const isPhoto = kind === 'photo';
  const Icon = isPhoto ? ImageIcon : Film;
  const accept = isPhoto ? 'image/jpeg,image/png' : 'video/mp4';
  const rule = isPhoto ? 'JPG or PNG, up to 10 MB' : 'MP4, up to 100 MB';

  const pick = async (file: File | undefined) => {
    if (!file) return;
    const base = { name: file.name, type: file.type, size: file.size };
    if (isPhoto) {
      const valid = ['image/jpeg', 'image/png'].includes(file.type) && file.size <= 10 * 1024 * 1024;
      onChange({ ...base, url: valid ? await readPhoto(file) : null });
    } else {
      onChange({ ...base, url: URL.createObjectURL(file) });
    }
    if (inputRef.current) inputRef.current.value = '';
  };

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-xs font-semibold text-foreground">
        {isPhoto ? 'Photo' : 'Video'} <span className="font-normal text-muted-foreground">(optional)</span>
      </label>
      <input id={id} ref={inputRef} type="file" accept={accept} className="sr-only" onChange={(event) => void pick(event.target.files?.[0])} />
      {value ? (
        <div className={cn('overflow-hidden rounded-lg border bg-card', error ? 'border-destructive' : 'border-border')}>
          <div className="relative aspect-video overflow-hidden bg-muted">
            {value.url && isPhoto && <img src={value.url} alt={`Photo ${value.name}`} className="absolute inset-0 h-full w-full object-contain" />}
            {value.url && !isPhoto && <video src={value.url} controls className="absolute inset-0 h-full w-full bg-muted object-contain" aria-label={`Video ${value.name}`} />}
            {!value.url && (
              <div className="flex h-full items-center justify-center text-muted-foreground">
                <Icon className="size-5" strokeWidth={1.5} />
              </div>
            )}
          </div>
          <div className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
            <span className="min-w-0 truncate text-foreground" title={value.name}>
              {value.name} <span className="text-muted-foreground">· {sizeText(value.size)}</span>
            </span>
            <Button type="button" variant="ghost" size="sm" onClick={() => onChange(null)} className="h-8 gap-1.5 px-2 text-xs" aria-label={`Remove ${isPhoto ? 'photo' : 'video'}`}>
              <Trash2 className="size-3.5" />
              Remove
            </Button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="flex aspect-video flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-muted px-3 text-center transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <Upload className="size-5 text-muted-foreground" strokeWidth={1.5} />
          <span className="text-xs font-medium text-foreground">Upload {isPhoto ? 'a photo' : 'a video'}</span>
          <span className="text-xs text-muted-foreground">{rule}</span>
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
