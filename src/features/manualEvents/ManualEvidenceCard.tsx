import { Camera, Film, ImageOff } from 'lucide-react';
import type { EvidenceFile } from './types';

/**
 * Evidence area of a manual event (TFV 358 AC 20, AC 21): the uploaded photo and video, or the
 * empty state. There is no camera, so there is no live view, clip request or detection overlay.
 */
export function ManualEvidenceCard({ photo, video }: { photo: EvidenceFile | null; video: EvidenceFile | null }) {
  const empty = !photo && !video;
  return (
    <section aria-labelledby="manual-evidence-heading" className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
      <div className="flex min-h-12 items-center justify-between gap-2 border-b border-border px-4 py-2.5">
        <div className="flex items-center gap-2">
          <Camera className="size-4 text-primary" strokeWidth={1.5} />
          <h2 id="manual-evidence-heading" className="text-sm font-semibold text-foreground">
            Evidence
          </h2>
          <span className="inline-flex h-6 items-center rounded-md border border-border bg-muted px-2 text-xs font-medium text-muted-foreground">Uploaded at create</span>
        </div>
      </div>
      {empty ? (
        <div role="status" className="flex flex-col items-center justify-center gap-2 px-4 py-14 text-center">
          <div className="flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <ImageOff className="size-5" strokeWidth={1.5} />
          </div>
          <p className="text-sm font-semibold text-foreground">No evidence</p>
          <p className="max-w-sm text-xs text-muted-foreground">No photo or video was uploaded when this event was created. Evidence cannot be added after save.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 p-4 md:grid-cols-2">
          {photo && (
            <figure className="flex flex-col gap-2">
              <div className="relative aspect-video overflow-hidden rounded-lg border border-border bg-muted">
                {photo.url ? <img src={photo.url} alt="Uploaded photo" className="absolute inset-0 h-full w-full object-contain" /> : <p className="flex h-full items-center justify-center text-xs text-muted-foreground">Photo not available in this browser.</p>}
              </div>
              <figcaption className="truncate text-xs text-muted-foreground">Photo · {photo.name}</figcaption>
            </figure>
          )}
          {video && (
            <figure className="flex flex-col gap-2">
              <div className="relative aspect-video overflow-hidden rounded-lg border border-border bg-muted">
                {video.url ? (
                  <video src={video.url} controls className="absolute inset-0 h-full w-full object-contain" aria-label="Uploaded video" />
                ) : (
                  <div className="flex h-full flex-col items-center justify-center gap-1 px-4 text-center text-xs text-muted-foreground">
                    <Film className="size-5" strokeWidth={1.5} />
                    The prototype keeps a video for the browser session it was uploaded in.
                  </div>
                )}
              </div>
              <figcaption className="truncate text-xs text-muted-foreground">Video · {video.name}</figcaption>
            </figure>
          )}
        </div>
      )}
    </section>
  );
}
