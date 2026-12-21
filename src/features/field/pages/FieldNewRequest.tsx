import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Check, Search, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useEvents } from '@/contexts/EventsContext';
import { useToast } from '@/contexts/ToastContext';
import type { FalconEvent } from '@/data/events';
import type { RequestEvent, RequestSource } from '@/features/preventive/types';
import { formatEventDate } from '@/lib/dateTime';
import { formatDistance, haversineDistanceMeters } from '@/lib/geo';
import { cn } from '@/lib/utils';
import { useFieldActions } from '../actions';
import { FIELD_CFG } from '../config';
import { useFieldSiteId } from '../hooks';
import { FieldAlert, FieldCard, FieldGroup, QueuedNotice, RequestTracker, SpanPicker } from '../parts';
import { FIELD_PATHS } from '../paths';
import { forecastStreet, streetPlace } from '../place';
import { validateFieldRequest } from '../rules';

const EVENT_ROWS = 6;
const LEVELS: ReadonlyArray<NonNullable<RequestEvent['level']>> = ['High', 'Medium', 'Low'];
type PlacedEvent = FalconEvent & { location: NonNullable<FalconEvent['location']> };

/**
 * Request rollers for a place: the event that shows the need, the cable span on a small map, and
 * why. From an AI assist card the street and its place come filled in. An Operator or an Admin
 * approves and plans the installation.
 */
export default function FieldNewRequest() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { addToast } = useToast();
  const { events } = useEvents();
  const { sendRequest } = useFieldActions();
  const siteId = useFieldSiteId();
  const ai = forecastStreet(params.get('street'));
  const aiPlace = useMemo(() => (ai ? streetPlace(ai.street) : null), [ai]);
  const source: RequestSource = ai ? 'ai_priority_site' : params.get('event') ? 'field_report' : 'map';

  const [eventId, setEventId] = useState<string | null>(params.get('event'));
  const [search, setSearch] = useState('');
  const [cableId, setCableId] = useState<string | null>(null);
  const [reason, setReason] = useState(ai ? `Priority site AI assist: ${ai.street.name}, 1 year chance ${Math.round(ai.year * 100)}%.` : '');
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [queued, setQueued] = useState(false);

  const placed = useMemo(() => events.filter((event): event is PlacedEvent => event.threatId === 'animal' && event.siteId === siteId && Boolean(event.location)), [events, siteId]);
  const chosen = placed.find((event) => event.id === eventId) ?? null;
  const centre = chosen?.location ?? aiPlace;
  const matches = useMemo(() => {
    const words = search.trim().toLowerCase();
    const list = words ? placed.filter((event) => `${event.id} ${event.type} ${event.source ?? ''}`.toLowerCase().includes(words)) : placed;
    const ranked = aiPlace
      ? [...list].sort((a, b) => haversineDistanceMeters(a.location, aiPlace) - haversineDistanceMeters(b.location, aiPlace))
      : [...list].sort((a, b) => Number(b.source === 'Field report') - Number(a.source === 'Field report') || b.captured.localeCompare(a.captured));
    return ranked.slice(0, EVENT_ROWS);
  }, [placed, search, aiPlace]);
  const shown = chosen && !matches.includes(chosen) ? [chosen, ...matches.slice(0, EVENT_ROWS - 1)] : matches;

  const errors = validateFieldRequest({ eventId: chosen?.id ?? null, spanId: cableId, reason });

  const submit = async () => {
    setSubmitted(true);
    if (Object.keys(errors).length || !chosen) return;
    setSaving(true);
    setError(null);
    try {
      const level = LEVELS.find((item) => item === chosen.priority) ?? null;
      const result = await sendRequest(
        {
          threatId: 'animal',
          siteId,
          event: { id: chosen.id, type: chosen.type, capturedAt: chosen.captured, device: chosen.device || null, level, lat: chosen.location.lat, lng: chosen.location.lng },
          reason: reason.trim(),
          source,
          cableId: cableId ?? undefined,
          street: ai?.street.name,
        },
        `Request roller for ${chosen.id}`,
      );
      if (result.queued) {
        setQueued(true);
        setSubmitted(false);
        return;
      }
      addToast('success', `Sent request ${result.result.id}.`);
      navigate(FIELD_PATHS.request(result.result.id), { replace: true });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The request was not sent. Try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      className="space-y-4 animate-in fade-in duration-200"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <FieldCard>
        <RequestTracker stage={null} />
        <p className="mt-3 text-xs text-muted-foreground">After it is sent, an Operator or Admin approves it and schedules the installation. The task then shows in the team Schedule.</p>
      </FieldCard>
      {queued && <QueuedNotice what="This request" />}
      {error && <FieldAlert>{error}</FieldAlert>}
      {ai && (
        <div className="flex items-start gap-2 rounded-lg border border-status-info-border bg-status-info-tint px-3 py-2 text-xs text-foreground">
          <Sparkles className="mt-0.5 size-4 shrink-0 text-status-info" />
          <span>
            Source: AI assist, priority site <span className="font-semibold">{ai.street.name}</span>. Events are sorted by distance to cabinet {aiPlace?.cabinet.replace('TPG_', '') ?? ai.street.areas[0]}.
          </span>
        </div>
      )}

      <FieldCard>
        <FieldGroup label="Event" hint="The event that shows the need for protection." error={submitted ? errors.event : undefined}>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" strokeWidth={1.5} />
            <input
              type="search"
              aria-label="Search events"
              placeholder="Search by event id or type"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="h-11 w-full rounded-lg border border-input bg-background pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-hidden focus:ring-1 focus:ring-primary"
            />
          </div>
          <div role="radiogroup" aria-label="Event" className="divide-y divide-border overflow-hidden rounded-lg border border-border">
            {shown.map((event) => {
              const active = event.id === chosen?.id;
              return (
                <button
                  key={event.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setEventId(event.id)}
                  className={cn('flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left hover:bg-muted focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary', active && 'bg-muted')}
                >
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="font-mono text-sm text-foreground">{event.id}</span>
                      {event.source === 'Field report' && <span className="rounded-[6px] border border-border bg-muted px-1.5 text-xs text-muted-foreground">Field report</span>}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {event.type} · {formatEventDate(event.captured)}
                      {aiPlace ? ` · ${formatDistance(haversineDistanceMeters(event.location, aiPlace))}` : ''}
                    </span>
                  </span>
                  {active && <Check className="size-4 shrink-0 text-foreground" strokeWidth={1.5} />}
                </button>
              );
            })}
            {!shown.length && <p className="px-3 py-4 text-center text-xs text-muted-foreground">No Animal and rodent event matches.</p>}
          </div>
        </FieldGroup>
      </FieldCard>

      <FieldCard>
        <FieldGroup label="Cable span" hint="Tap a line on the map or choose from the nearest spans." error={submitted ? errors.span : undefined}>
          <SpanPicker siteId={siteId} place={centre ?? null} value={cableId} onChange={(id) => setCableId(id)} />
        </FieldGroup>
      </FieldCard>

      <FieldCard>
        <FieldGroup label="Reason" htmlFor="request-reason" error={submitted ? errors.reason : undefined}>
          <textarea
            id="request-reason"
            rows={3}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Why does this place need a roller?"
            className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-hidden focus:ring-1 focus:ring-primary"
          />
          <p className="text-right font-mono text-xs tabular-nums text-muted-foreground">{`${reason.length} / ${FIELD_CFG.reasonMaxLength}`}</p>
        </FieldGroup>
      </FieldCard>

      <Button type="submit" disabled={saving} className="h-11 w-full text-sm font-semibold">
        {saving ? 'Sending...' : 'Send request'}
      </Button>
    </form>
  );
}
