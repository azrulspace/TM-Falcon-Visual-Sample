import { useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { TextAreaField } from '@/components/common/FormFields';
import { ResponsiveDialogContent } from '@/components/common/ResponsiveDialogContent';
import { Button } from '@/components/ui/button';
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/contexts/ToastContext';
import type { FalconEvent } from '@/data/events';
import { LineMap } from '@/features/assets/LineMap';
import { readCategoryColour } from '@/features/assets/palette';
import { useCableLines } from '@/features/deterrent/PlaceCard';
import type { ThreatId } from '@/features/threats/types';
import { useUiMode } from '@/hooks/useUiMode';
import { formatEventDate } from '@/lib/dateTime';
import { cn } from '@/lib/utils';
import { PREVENTIVE_CFG } from './config';
import { PreventiveError } from './localAdapter';
import { validateNewRequest } from './rules';
import { preventiveApi } from './store';
import type { RequestEvent } from './types';

/** Events in the list at once. The search reaches the rest. */
const MAX_ROWS = 50;

const LEVELS: ReadonlyArray<NonNullable<RequestEvent['level']>> = ['High', 'Medium', 'Low'];

type PlacedEvent = FalconEvent & { location: NonNullable<FalconEvent['location']> };

/** Events within about ten metres share one place on the map. */
const placeKey = ({ location }: PlacedEvent) => `${location.lat.toFixed(4)},${location.lng.toFixed(4)}`;

/** Request passive protection: the event that shows the need, from the map or the list, and why. */
export function NewRequestDialog({
  open,
  onOpenChange,
  threatId,
  siteId,
  events,
  sourceEventId,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  threatId: ThreatId;
  siteId: string;
  events: FalconEvent[];
  /** An event chosen elsewhere, for example from its map popup. */
  sourceEventId?: string | null;
  onCreated: (id: string) => void;
}) {
  const { addToast } = useToast();
  const { isTablet } = useUiMode();
  const placed = useMemo(() => events.filter((event): event is PlacedEvent => Boolean(event.location)), [events]);
  const [eventId, setEventId] = useState('');
  const [search, setSearch] = useState('');
  const [reason, setReason] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setEventId(sourceEventId ?? '');
    setSearch(sourceEventId ?? '');
    setReason('');
    setSubmitted(false);
    setError(null);
  }, [open, sourceEventId]);

  const chosen = placed.find((event) => event.id === eventId);
  const matches = useMemo(() => {
    const words = search.trim().toLowerCase();
    return words ? placed.filter((event) => `${event.id} ${event.type}`.toLowerCase().includes(words)) : placed;
  }, [placed, search]);

  const brand = readCategoryColour('purple');
  const places = useMemo(() => {
    const groups = new Map<string, PlacedEvent[]>();
    for (const event of placed) groups.set(placeKey(event), [...(groups.get(placeKey(event)) ?? []), event]);
    return groups;
  }, [placed]);
  const points = useMemo(
    () =>
      [...places].map(([id, own]) => ({
        id,
        lat: own[0].location.lat,
        lng: own[0].location.lng,
        colour: brand,
        radius: own.length > 99 ? 18 : own.length > 9 ? 15 : 12,
        label: String(own.length),
        name: `${own.length} ${own.length === 1 ? 'event' : 'events'} at this place. Choose the newest, ${own[0].id}.`,
      })),
    [places, brand],
  );
  const first = chosen ?? placed[0];
  const centre = useMemo(() => ({ lat: first?.location.lat ?? 0, lng: first?.location.lng ?? 0 }), [first?.location.lat, first?.location.lng]);
  const lines = useCableLines(centre);
  const level = LEVELS.find((item) => item === chosen?.priority) ?? null;
  const input = {
    threatId,
    siteId: chosen?.siteId ?? siteId,
    event: chosen ? { id: chosen.id, type: chosen.type, capturedAt: chosen.captured, device: chosen.device || null, level, lat: chosen.location.lat, lng: chosen.location.lng } : null,
    reason,
  };
  const errors = validateNewRequest(input);

  const submit = async () => {
    setSubmitted(true);
    if (Object.keys(errors).length) return;
    setSaving(true);
    setError(null);
    try {
      const request = await preventiveApi.createRequest(input);
      addToast('success', `Sent request ${request.id}.`);
      onOpenChange(false);
      onCreated(request.id);
    } catch (caught) {
      setError(caught instanceof PreventiveError ? caught.message : 'Could not send the request. Try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <ResponsiveDialogContent className="sm:max-w-3xl">
        <DialogHeader className="border-b border-border pb-3">
          <DialogTitle className="text-sm font-semibold text-foreground">Request passive protection</DialogTitle>
          <DialogDescription className="text-xs">Pick the event on the map or in the list. An Operator or an Admin approves the request and plans the installation.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4 text-xs">
          {error && (
            <p role="alert" className="rounded-lg border border-status-offline-border bg-status-offline-tint px-3 py-2 text-destructive">
              {error}
            </p>
          )}
          <fieldset className="space-y-1.5">
            <legend className="mb-1.5 font-semibold text-foreground">Event</legend>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-[3fr_2fr]">
              <LineMap
                label="Places of the events"
                lines={lines}
                fitKey={`${open}:${eventId ? placeKey(first) : 'all'}`}
                focus={chosen ? { ...centre, zoom: 16 } : null}
                points={points}
                selectedPointId={chosen ? placeKey(chosen) : null}
                onSelectPoint={(id) => id && setEventId(places.get(id)![0].id)}
                className="h-64 md:h-72"
              />
              <div className="flex min-w-0 flex-col gap-2 md:h-72">
                <div className="relative shrink-0">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" strokeWidth={1.5} />
                  <input
                    type="search"
                    aria-label="Search events"
                    placeholder="Search events"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    className={cn('w-full rounded-md border border-input bg-background pl-9 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus:outline-hidden focus:ring-2 focus:ring-primary', isTablet ? 'h-11 text-sm' : 'h-9')}
                  />
                </div>
                <div role="radiogroup" aria-label="Events" className="flex max-h-56 min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto p-px md:max-h-none">
                  {matches.slice(0, MAX_ROWS).map((event) => (
                    <button
                      key={event.id}
                      type="button"
                      role="radio"
                      aria-checked={event.id === eventId}
                      onClick={() => setEventId(event.id)}
                      className={cn(
                        'flex shrink-0 flex-col gap-0.5 rounded-lg border px-3 py-2 text-left transition-colors hover:bg-muted focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary',
                        event.id === eventId ? 'border-ring bg-muted' : 'border-border',
                      )}
                    >
                      <span className="font-mono text-foreground">{event.id}</span>
                      <span className="text-foreground">{event.type}</span>
                      <span className="text-muted-foreground">{formatEventDate(event.captured)}</span>
                    </button>
                  ))}
                  {!matches.length && <p className="rounded-lg border border-dashed border-border px-3 py-6 text-center text-muted-foreground">No event matches.</p>}
                  {matches.length > MAX_ROWS && <p className="px-1 py-1 text-muted-foreground">{`Showing ${MAX_ROWS} of ${matches.length}. Search to narrow the list.`}</p>}
                </div>
              </div>
            </div>
            {submitted && errors.event && (
              <p role="alert" className="text-destructive">
                {errors.event}
              </p>
            )}
          </fieldset>
          <TextAreaField label="Why does this place need protection?" value={reason} onChange={setReason} rows={2} counter={`${reason.length} / ${PREVENTIVE_CFG.reasonMaxLength}`} error={submitted ? errors.reason : undefined} />
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} className="h-9 px-3.5 text-xs">
            Cancel
          </Button>
          <Button onClick={() => void submit()} disabled={saving} className="h-9 px-4 text-xs font-semibold">
            {saving ? 'Sending...' : 'Send request'}
          </Button>
        </DialogFooter>
      </ResponsiveDialogContent>
    </Dialog>
  );
}
