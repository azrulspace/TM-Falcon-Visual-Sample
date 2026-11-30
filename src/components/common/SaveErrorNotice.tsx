import { AlertCircle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';

export interface SaveError {
  message: string;
  /** Someone else changed the data: offer Reload instead of Retry. */
  conflict: boolean;
}

/** Inline save error with Retry, or Reload when someone else changed the data. */
export function SaveErrorNotice({ error, onRetry }: { error: SaveError | null; onRetry?: () => void }) {
  if (!error) return null;
  return (
    <div role="alert" className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
      <AlertCircle className="mt-0.5 size-4 shrink-0" />
      <div className="flex-1 space-y-2">
        <p>{error.message}</p>
        {error.conflict ? (
          <Button size="sm" variant="outline" className="h-8 gap-1.5 px-3 text-xs" onClick={() => window.location.reload()}>
            <RefreshCw className="size-3.5" />
            Reload
          </Button>
        ) : (
          onRetry && (
            <Button size="sm" variant="outline" className="h-8 px-3 text-xs" onClick={onRetry}>
              Retry
            </Button>
          )
        )}
      </div>
    </div>
  );
}
