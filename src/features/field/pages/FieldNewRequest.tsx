import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useEvents } from '@/contexts/EventsContext';
import type { FalconEvent } from '@/data/events';
import type { RequestEvent, RequestSource } from '@/features/preventive/types';
import { formatEventDate } from '@/lib/dateTime';
import { haversineDistanceMeters } from '@/lib/geo';
import { useFieldActions } from '../actions';
import { FIELD_CFG, REASON_IDEAS } from '../config';
import { useFieldSiteId } from '../hooks';
import { ActionBar, CablePicker, ChoiceRow, FIELD_TEXTAREA, FieldAlert, FieldCard, FieldGroup, FieldSearch, ListRow, PrimaryLink, RowList, SecondaryLink, SentPill, SentScreen, stillNeeded, SubmitButton } from '../parts';
import { FIELD_PATHS } from '../paths';
import { forecastStreet, placeName, streetPlace } from '../place';
import { validateFieldRequest } from '../rules';

const EVENT_ROWS = 5;
const LEVELS: ReadonlyArray<NonNullable<RequestEvent['level']>> = ['High', 'Medium', 'Low'];
const NEEDS = { event: 'the event', reason: 'the reason' } as const;
type PlacedEvent = FalconEvent & { location: NonNullable<FalconEvent['location']> };

/**
 * Request rollers near an event: the event gives the place, the nearest cable is chosen, and the
 * person says why. An Operator or an Admin approves it, then sets the date and the team.
 */
export default function FieldNewRequest() {
  const [params] = useSearchParams();
  const { events } = useEvents();
  const { sendRequest } = useFieldActions();
  const siteId = useFieldSiteId();
  const area = forecastStreet(params.get('street'))?.street ?? null;
  const areaPlace = useMemo(() => (area ? streetPlace(area) : null), [area]);

  const [eventId, setEventId] = useState<string | null>(params.get('event'));
  const [choosing, setChoosing] = useState(!params.get('event'));
  const [search, setSearch] = useState('');
  const [cableId, setCableId] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<{ id: string | null } | null>(null);

  const placed = useMemo(() => events.filter((event): event is PlacedEvent => event.threatId === 'animal' && event.siteId === siteId && Boolean(event.location)), [events, siteId]);
  const chosen = placed.find((event) => event.id === eventId) ?? null;
  const matches = useMemo(() => {
    const words = search.trim().toLowerCase();
    const list = words ? placed.filter((event) => `${event.id} ${event.type} ${event.source ?? ''}`.toLowerCase().includes(words)) : placed;
    const ranked = areaPlace
      ? [...list].sort((a, b) => haversineDistanceMeters(a.location, areaPlace) - haversineDistanceMeters(b.location, areaPlace))
      : [...list].sort((a, b) => Number(b.source === 'Field report') - Number(a.source === 'Field report') || b.captured.localeCompare(a.captured));
    return ranked.slice(0, EVENT_ROWS);
  }, [placed, search, areaPlace]);

  const errors = validateFieldRequest({ eventId: chosen?.id ?? null, reason });
  const missing = (Object.keys(errors) as Array<keyof typeof NEEDS>).map((key) => NEEDS[key]);
  const source: RequestSource = area ? 'ai_priority_site' : chosen?.source === 'Field report' ? 'field_report' : 'map';
  const choose = (event: PlacedEvent) => {
    if (event.id !== eventId) setCableId(null);
    setEventId(event.id);
    setChoosing(false);
  };
  const about = (event: PlacedEvent) => (
    <>
      <span className="font-mono">{event.id}</span> · {placeName(event.location) ?? formatEventDate(event.captured)}
    </>
  );

  const submit = async () => {
    setSubmitted(true);
    if (missing.length || !chosen) return;
    setSaving(true);
    setError(null);
    try {
      const result = await sendRequest(
        {
          threatId: 'animal',
          siteId,
          event: { id: chosen.id, type: chosen.type, capturedAt: chosen.captured, device: chosen.device || null, level: LEVELS.find((item) => item === chosen.priority) ?? null, lat: chosen.location.lat, lng: chosen.location.lng },
          reason: reason.trim(),
          source,
          cableId: cableId ?? undefined,
          street: area?.name,
        },
        `Roller request for ${chosen.id}`,
      );
      setSent({ id: result.queued ? null : result.result.id });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The request was not sent. Try again.');
    } finally {
      setSaving(false);
    }
  };

  if (sent)
    return (
      <SentScreen
        queued={!sent.id}
        title="Request sent"
        actions={
          <>
            {sent.id && <SecondaryLink to={FIELD_PATHS.request(sent.id)}>View request</SecondaryLink>}
            <PrimaryLink to={FIELD_PATHS.home}>Done</PrimaryLink>
          </>
        }
      >
        <p>
          <span className="font-mono text-foreground">{sent.id}</span> is waiting for approval. An Operator or Admin sets the date and the team.
        </p>
      </SentScreen>
    );

  return (
    <form
      noValidate
      className="flex flex-1 flex-col gap-4 animate-in fade-in duration-200"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <FieldCard>
        <FieldGroup label="Near which event?" hint={choosing ? 'Not on the list? Report the event first, then request the roller from it.' : undefined} error={submitted ? errors.event : undefined}>
          {chosen && !choosing ? (
            <>
              <RowList label="Event">
                <ListRow to={null} title={chosen.type} detail={about(chosen)} trailing={chosen.source === 'Field report' ? <SentPill status="Field report" tone="waiting" /> : undefined} />
              </RowList>
              <Button type="button" variant="outline" onClick={() => setChoosing(true)} className="h-11 w-full text-sm">
                Choose another event
              </Button>
            </>
          ) : (
            <>
              <FieldSearch label="Search events" placeholder="Search by event id or type" value={search} onChange={setSearch} />
              <div role="radiogroup" aria-label="Event" className="divide-y divide-border overflow-hidden rounded-lg border border-border">
                {matches.map((event) => (
                  <ChoiceRow key={event.id} active={event.id === eventId} onChoose={() => choose(event)} title={event.type} detail={about(event)} trailing={event.source === 'Field report' ? <SentPill status="Field report" tone="waiting" /> : undefined} />
                ))}
                {!matches.length && <p className="px-3 py-4 text-center text-xs text-muted-foreground">No event matches.</p>}
              </div>
              <div className="flex">
                <SecondaryLink to={FIELD_PATHS.newEvent({ street: area?.name })}>Report an event</SecondaryLink>
              </div>
            </>
          )}
        </FieldGroup>
      </FieldCard>

      {chosen && (
        <FieldCard>
          <FieldGroup label="Cable" hint="The nearest cable is chosen. Tap another line if it is a different one.">
            <CablePicker siteId={siteId} place={chosen.location} value={cableId} onChange={setCableId} />
          </FieldGroup>
        </FieldCard>
      )}

      <FieldCard>
        <FieldGroup label="Why does it need a roller?" htmlFor="request-reason" error={submitted ? errors.reason : undefined}>
          <div className="flex flex-wrap gap-2">
            {REASON_IDEAS.map((idea) => (
              <Button key={idea} type="button" variant="outline" disabled={reason.includes(idea)} onClick={() => setReason((text) => `${text.trim()}${text.trim() ? ' ' : ''}${idea}.`)} className="h-11 text-sm font-normal">
                {idea}
              </Button>
            ))}
          </div>
          <textarea id="request-reason" rows={3} maxLength={FIELD_CFG.reasonMaxLength} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Choose above, or write it" className={FIELD_TEXTAREA} />
        </FieldGroup>
      </FieldCard>

      {error && <FieldAlert>{error}</FieldAlert>}
      <ActionBar note={stillNeeded(missing)}>
        <SubmitButton saving={saving} savingLabel="Sending...">
          Send request
        </SubmitButton>
      </ActionBar>
    </form>
  );
}
