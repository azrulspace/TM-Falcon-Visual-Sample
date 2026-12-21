import { useId, useRef, useState } from 'react';
import { Film, ImageIcon, Trash2, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { readPhoto } from '@/lib/readPhoto';
import { cn } from '@/lib/utils';
import type { EvidenceFile } from './types';

const sizeText = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

/**
 * One evidence slot of the Create event form (TFV 358 FR 18): a photo (JPG or PNG, up to 10 MB)
 * or a video (MP4, up to 100 MB). Choose a file or drop it on the slot. The file is checked on save; a wrong file shows its error.
 */
export function EvidencePicker({ kind, label, maxEdge, value, error, onChange }: { kind: 'photo' | 'video'; /** Replaces Photo or Video. */ label?: string; /** Longest side of a stored photo, in pixels. */ maxEdge?: number; value: EvidenceFile | null; error?: string; onChange: (file: EvidenceFile | null) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const id = useId();
  const [dragging, setDragging] = useState(false);
  const isPhoto = kind === 'photo';
  const Icon = isPhoto ? ImageIcon : Film;
  const accept = isPhoto ? 'image/jpeg,image/png' : 'video/mp4';
  const rule = isPhoto ? 'JPG or PNG, up to 10 MB' : 'MP4, up to 100 MB';

  const pick = async (file: File | undefined) => {
    if (!file) return;
    const base = { name: file.name, type: file.type, size: file.size };
    if (isPhoto) {
      const valid = ['image/jpeg', 'image/png'].includes(file.type) && file.size <= 10 * 1024 * 1024;
      onChange({ ...base, url: valid ? await readPhoto(file, maxEdge) : null });
    } else {
      onChange({ ...base, url: URL.createObjectURL(file) });
    }
    if (inputRef.current) inputRef.current.value = '';
  };

  return (
    <div className="flex flex-col gap-1.5 text-xs">
      <label htmlFor={id} className="text-xs font-semibold text-foreground">
        {label ?? (isPhoto ? 'Photo' : 'Video')} (optional)
      </label>
      <input id={id} ref={inputRef} type="file" accept={accept} tabIndex={-1} className="sr-only" onChange={(event) => void pick(event.target.files?.[0])} />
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
          aria-label={`Choose a ${kind}. ${rule}`}
          onClick={() => inputRef.current?.click()}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            void pick(event.dataTransfer.files[0]);
          }}
          className={cn(
            'flex w-full cursor-pointer items-center gap-3 rounded-lg border border-dashed p-3 text-left transition-colors hover:border-border-strong hover:bg-muted focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary',
            error ? 'border-destructive' : dragging ? 'border-ring bg-muted' : 'border-input bg-background',
          )}
        >
          <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-md border border-border bg-card text-muted-foreground">
            <Icon className="size-4" strokeWidth={1.5} />
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="font-medium text-foreground">Choose or drop a {kind}</span>
            <span className="text-muted-foreground">{rule}</span>
          </span>
          <Upload aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" strokeWidth={1.5} />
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
