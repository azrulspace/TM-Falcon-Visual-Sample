import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertCircle, CloudOff, MapPin, Plus, Shield } from 'lucide-react';
import { useAppContext } from '@/contexts/AppContext';
import { MANUAL_EVENT_CFG } from '@/features/manualEvents/config';
import type { ManualLevel } from '@/features/manualEvents/types';
import { THREAT_IDS, THREAT_TAG_IDS } from '@/features/threats/config';
import { canThreat, canViewThreat, threatById } from '@/features/threats/rules';
import type { ThreatId } from '@/features/threats/types';
import { ThreatIcon } from '@/features/threats/ThreatIcon';
import { getServerNow } from '@/lib/dateTime';
import { getRoleFromAccountLabel } from '@/lib/permissions';
import { cn } from '@/lib/utils';
import { useFieldActions } from '../actions';
import { FIELD_CFG } from '../config';
import { EvidenceCapture } from '../EvidenceCapture';
import { useFieldSiteId, useMyPosition } from '../hooks';
import { LocationPicker, PHONE_TEXT } from '../LocationPicker';
import { ActionBar, ChoiceRow, FIELD_TEXTAREA, FieldAlert, FieldGroup, PrimaryLink, SECONDARY, SecondaryLink, SentScreen, stillNeeded, SubmitButton } from '../parts';
import { FIELD_PATHS } from '../paths';
import { forecastStreet, placeParts, streetPlace } from '../place';
import { validateFieldEvent } from '../rules';
import { draftStore, EMPTY_REPORT, type ReportDraft, useDraft } from '../useDraft';

const LEVELS: ReadonlyArray<{ value: ManualLevel; label: string; hint: string }> = [
  { value: 'High', label: 'High', hint: 'Cable cut or no service' },
  { value: 'Medium', label: 'Medium', hint: 'Damaged, still works' },
  { value: 'Low', label: 'Low', hint: 'Only signs, such as a nest' },
];
const NEEDS = { evidence: 'a photo', location: 'the place', threat: 'what it is', level: 'how bad it is', note: 'a shorter note' } as const;

function Problem({ children }: { children: string }) {
  return (
    <p role="alert" className="flex items-center gap-1.5 pt-2 text-sm text-destructive">
      <AlertCircle className="size-4 shrink-0" />
      {children}
    </p>
  );
}

const thisMinute = (now: Date) => new Date(Math.floor(now.getTime() / 60_000) * 60_000).toISOString();

/**
 * Report an event, in the order a person works on site: show it, say where, say what. A photo or a
 * video is required. It becomes an event with the source Field report, which an Operator reviews.
 */
function Report({ asked }: { asked: string | null }) {
  const { accountLabel, actor } = useAppContext();
  const role = getRoleFromAccountLabel(accountLabel);
  const { sendEvent, online } = useFieldActions();
  const siteId = useFieldSiteId();
  const street = forecastStreet(asked)?.street ?? null;
  const allowed = useMemo(() => THREAT_IDS.filter((id) => canViewThreat(role, id)), [role]);

  // One draft for a new report, and one for each area to check, so two never mix.
  const { draft, started, kept, patch, clear } = useDraft<ReportDraft>(street ? `report:${street.name}` : 'report', () => {
    const start = street && streetPlace(street);
    return { ...EMPTY_REPORT, place: start ? { lat: start.lat, lng: start.lng, from: 'area', label: street.name } : null, threatId: street ? 'animal' : allowed.length === 1 ? allowed[0] : null };
  });
  const { evidence, place, note } = draft;
  const threatId = draft.threatId as ThreatId | null;
  const level = draft.level as ManualLevel | null;
  const hasEvidence = Boolean(evidence.photo || evidence.video);
  // The device looks for the place again until there is a photo: only then does the place belong to it.
  const { state, position } = useMyPosition(!place || (place.from === 'phone' && !hasEvidence));
  useEffect(() => {
    if (!position) return;
    const now = draftStore.read<ReportDraft>(street ? `report:${street.name}` : 'report')?.value.place;
    if (!now || now.from === 'phone') patch({ place: { ...position, from: 'phone' } });
  }, [position, patch, street]);
  const lost = !place && (state === 'outside' || state === 'denied' || state === 'unavailable');
  const [moving, setMoving] = useState(false);
  const [writing, setWriting] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<{ id: string | null; animal: boolean } | null>(null);

  // The area stays in the text, so an Operator reads why the person was there.
  const suffix = street ? `\nChecked the AI risk area ${street.name}.` : '';
  const noteMax = Math.min(FIELD_CFG.noteMaxLength, MANUAL_EVENT_CFG.descriptionMaxLength) - suffix.length;
  const errors = validateFieldEvent({ hasEvidence, lat: place?.lat ?? null, lng: place?.lng ?? null, threatId, level, note }, allowed);
  const missing = (Object.keys(errors) as Array<keyof typeof NEEDS>).map((key) => NEEDS[key]);

  const submit = async () => {
    setSubmitted(true);
    if (missing.length || !place || !threatId || !level) {
      // The first thing that is missing comes into view, with its message.
      requestAnimationFrame(() => form.current?.querySelector('[role="alert"]')?.scrollIntoView({ block: 'center' }));
      return;
    }
    setSaving(true);
    setError(null);
    const now = getServerNow();
    try {
      const result = await sendEvent({
        input: {
          siteId,
          lat: place.lat,
          lng: place.lng,
          tagIds: [THREAT_TAG_IDS[threatId]],
          happenedAt: thisMinute(now),
          reportedAt: thisMinute(now),
          description: `${note.trim() || threatById(threatId).name}${suffix}`,
          level,
          acknowledge: false,
          photo: evidence.photo,
          video: evidence.video,
          reportSource: 'field_report',
        },
        actor: { name: actor.name, role },
      });
      setSent({ id: result.queued ? null : result.result.id, animal: threatId === 'animal' });
      clear();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The event was not sent. Try again.');
    } finally {
      setSaving(false);
    }
  };

  const again = () => {
    clear();
    setMoving(false);
    setWriting(false);
    setSubmitted(false);
    setSent(null);
  };

  if (sent) {
    const canAsk = sent.id && sent.animal && canThreat(role, 'animal', 'preventive.request');
    return (
      <SentScreen
        queued={!sent.id}
        title="Report sent"
        actions={
          <>
            <button type="button" onClick={again} className={SECONDARY}>
              Report another
            </button>
            <PrimaryLink to={FIELD_PATHS.home}>Done</PrimaryLink>
          </>
        }
      >
        <p>
          <span className="font-mono text-foreground">{sent.id}</span> is with the Operator now. Follow it in Sent.
        </p>
        {canAsk && (
          <div className="flex w-full pt-4">
            <SecondaryLink to={FIELD_PATHS.newRequest({ event: sent.id, street: street?.name })} icon={<Shield className="size-4" strokeWidth={1.5} />}>
              Request a roller for this place
            </SecondaryLink>
          </div>
        )}
      </SentScreen>
    );
  }

  const label = place ? (place.label ?? placeParts(place).title) : state === 'locating' ? 'Finding your location...' : 'Place not set';
  const open = moving || lost;
  return (
    <form
      ref={form}
      noValidate
      className="flex flex-1 flex-col animate-in fade-in duration-200"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <EvidenceCapture value={evidence} onChange={(next) => patch({ evidence: next })} />
      {submitted && errors.evidence && <Problem>{errors.evidence}</Problem>}
      {evidence.video && (
        <p className="flex items-start gap-1.5 pt-2 text-sm text-foreground">
          <CloudOff className="mt-0.5 size-4 shrink-0 text-status-warning" />
          {online ? 'Keep this app open until the video is sent.' : 'No signal. Keep this app open until the video is sent, or add a photo too.'}
        </p>
      )}

      <div className="w-full flex-1 space-y-6 py-4 lg:max-w-2xl">
        <section aria-label="Place" className="space-y-3">
          <div className="flex items-center gap-3">
            <MapPin className={cn('size-6 shrink-0', place ? 'text-status-online' : 'text-muted-foreground')} strokeWidth={1.5} />
            <div role="status" className="min-w-0 flex-1">
              <p className="type-18 font-bold text-foreground">{label}</p>
              <p className="text-sm text-muted-foreground">{street && place?.from === 'area' ? 'Move the pin to the exact spot' : place?.from === 'phone' ? 'Found by this device' : place ? 'Set by you' : PHONE_TEXT[state]}</p>
            </div>
            {!lost && (
              <button type="button" aria-expanded={open} onClick={() => setMoving((value) => !value)} className="-mr-2 h-11 shrink-0 rounded-md px-2 text-sm font-semibold text-link focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring">
                {open ? 'Close' : 'Change'}
              </button>
            )}
          </div>
          {open && <LocationPicker siteId={siteId} value={place} auto={false} onChange={(next) => { setMoving(true); patch({ place: next }); }} />}
          {submitted && errors.location && <Problem>{errors.location}</Problem>}
        </section>

        <FieldGroup label="What is it?" error={submitted ? errors.threat : undefined}>
          <div role="radiogroup" aria-label="Threat type" className="grid auto-cols-fr grid-flow-col gap-2">
            {allowed.map((id) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={threatId === id}
                onClick={() => patch({ threatId: id })}
                className={cn('flex min-h-24 flex-col items-center justify-center gap-1.5 rounded-xl border-2 px-1.5 py-2 text-center text-sm font-semibold text-foreground hover:bg-muted focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring', threatId === id ? 'border-ring bg-muted' : 'border-border-strong bg-card')}
              >
                <ThreatIcon threatId={id} className="size-6" />
                {threatById(id).name}
              </button>
            ))}
          </div>
        </FieldGroup>

        <FieldGroup label="How bad is it?" error={submitted ? errors.level : undefined}>
          <div role="radiogroup" aria-label="How bad is it?" className="divide-y divide-border overflow-hidden rounded-xl border border-border-strong bg-card">
            {LEVELS.map((option) => (
              <ChoiceRow key={option.value} active={option.value === level} onChoose={() => patch({ level: option.value })} title={option.label} detail={option.hint} />
            ))}
          </div>
        </FieldGroup>

        {writing || note ? (
          <FieldGroup label="Note" htmlFor="field-note" error={submitted ? errors.note : undefined}>
            <textarea id="field-note" autoFocus={writing} rows={3} maxLength={noteMax} value={note} onChange={(event) => patch({ note: event.target.value })} placeholder="What did you see?" className={FIELD_TEXTAREA} />
          </FieldGroup>
        ) : (
          <button type="button" onClick={() => setWriting(true)} className={cn(SECONDARY, 'w-full flex-none')}>
            <Plus className="size-5" strokeWidth={1.5} />
            Add a note
          </button>
        )}

        <div className="flex justify-end">
          {started && hasEvidence && (
            <button type="button" onClick={again} className="h-11 text-sm font-semibold text-foreground hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring">
              Start again
            </button>
          )}
        </div>
        {error && <FieldAlert>{error}</FieldAlert>}
      </div>
      <ActionBar note={stillNeeded(missing) ?? (kept ? undefined : 'This device is full. Keep the app open until this is sent.')}>
        <SubmitButton saving={saving} savingLabel="Sending...">
          Send
        </SubmitButton>
      </ActionBar>
    </form>
  );
}

export default function FieldNewEvent() {
  const street = useSearchParams()[0].get('street');
  return <Report key={street} asked={street} />;
}
