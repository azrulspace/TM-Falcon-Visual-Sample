import { useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';

/** Dashed drop area for NEPS zips. The Browse button gives the same choice from the keyboard. */
export function ImportDropZone({ onFiles, error, disabled }: { onFiles: (files: File[]) => void; error?: string; disabled?: boolean }) {
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const { isTablet } = useUiMode();
  return (
    <div className="space-y-2">
      <div
        onDragOver={(event) => {
          event.preventDefault();
          if (!disabled) setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => {
          event.preventDefault();
          setOver(false);
          if (!disabled) onFiles([...event.dataTransfer.files]);
        }}
        data-drag-over={over}
        className={cn('flex max-w-3xl flex-col items-center gap-2 rounded-xl border border-dashed p-8 text-center text-xs transition-colors', over ? 'border-primary bg-primary/10' : 'border-border-strong bg-card', disabled && 'opacity-60')}
      >
        <span className="flex size-10 items-center justify-center rounded-lg bg-muted text-muted-foreground">
          <Upload className="size-5" />
        </span>
        <p className="text-sm font-semibold text-foreground">Drop NEPS zips here</p>
        <p className="text-muted-foreground">Up to 10 zips, 200 MB in total. One shapefile per zip.</p>
        <Button type="button" variant="outline" size="sm" disabled={disabled} className={isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs'} onClick={() => input.current?.click()}>
          Browse
        </Button>
        <input
          ref={input}
          type="file"
          multiple
          accept=".zip,application/zip"
          aria-label="Choose NEPS zips"
          tabIndex={-1}
          className="sr-only"
          onChange={(event) => {
            onFiles([...(event.target.files ?? [])]);
            event.target.value = '';
          }}
        />
      </div>
      {error && (
        <p role="alert" className="max-w-3xl rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
