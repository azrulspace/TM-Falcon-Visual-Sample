import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CloudOff, Shield, TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAppContext } from '@/contexts/AppContext';
import { MANUAL_EVENT_CFG } from '@/features/manualEvents/config';
import type { ManualLevel } from '@/features/manualEvents/types';
import { THREAT_IDS, THREAT_TAG_IDS } from '@/features/threats/config';
import { canThreat, canViewThreat, threatById } from '@/features/threats/rules';
import type { ThreatId } from '@/features/threats/types';
import { ThreatIcon } from '@/features/threats/ThreatIcon';
import { getServerNow } from '@/lib/dateTime';
import { getRoleFromAccountLabel } from '@/lib/permissions';
import { useFieldActions } from '../actions';
import { FIELD_CFG } from '../config';
import { EvidenceCapture, NO_EVIDENCE, type Evidence } from '../EvidenceCapture';
import { useFieldSiteId } from '../hooks';
import { LocationPicker, type PickedPlace } from '../LocationPicker';
import { ActionBar, ChipGroup, ChoiceRow, FIELD_TEXTAREA, FieldAlert, FieldCard, FieldGroup, PrimaryLink, SecondaryLink, SentScreen, stillNeeded, SubmitButton } from '../parts';
import { FIELD_PATHS } from '../paths';
import { forecastStreet, streetPlace } from '../place';
import { validateFieldEvent } from '../rules';

const LEVELS: ReadonlyArray<{ value: ManualLevel; label: string; hint: string }> = [
  { value: 'High', label: 'High', hint: 'A cable is cut or the service is down' },
  { value: 'Medium', label: 'Medium', hint: 'There is damage, the service still works' },
  { value: 'Low', label: 'Low', hint: 'Only signs, such as a nest or animals' },
];
const NEEDS = { evidence: 'evidence', location: 'location', threat: 'threat type', level: 'how serious it is', note: 'a shorter note' } as const;

const thisMinute = (now: Date) => new Date(Math.floor(now.getTime() / 60_000) * 60_000).toISOString();

/**
 * Report an event, in the order a person works on site: show it, say where, say what. A photo or a
 * video is required. It becomes an event with the source Field report, which an Operator reviews.
 */
export default function FieldNewEvent() {
  const [params] = useSearchParams();
  const { accountLabel, actor } = useAppContext();
  const role = getRoleFromAccountLabel(accountLabel);
  const { sendEvent, online } = useFieldActions();
  const siteId = useFieldSiteId();
  const street = forecastStreet(params.get('street'))?.street ?? null;
  const allowed = useMemo(() => THREAT_IDS.filter((id) => canViewThreat(role, id)), [role]);

  const [evidence, setEvidence] = useState<Evidence>(NO_EVIDENCE);
  const [place, setPlace] = useState<PickedPlace | null>(() => {
    const start = street && streetPlace(street);
    return start ? { lat: start.lat, lng: start.lng, from: 'area', label: street.name } : null;
  });
  const [threatId, setThreatId] = useState<ThreatId | null>(street ? 'animal' : allowed.length === 1 ? allowed[0] : null);
  const [level, setLevel] = useState<ManualLevel | null>(null);
  const [note, setNote] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<{ id: string | null; withVideo: boolean } | null>(null);

  // The area stays in the text, so an Operator reads why the person was there.
  const suffix = street ? `\nChecked the AI risk area ${street.name}.` : '';
  const noteMax = Math.min(FIELD_CFG.noteMaxLength, MANUAL_EVENT_CFG.descriptionMaxLength) - suffix.length;
  const errors = validateFieldEvent({ hasEvidence: Boolean(evidence.photo || evidence.video), lat: place?.lat ?? null, lng: place?.lng ?? null, threatId, level, note }, allowed);
  const missing = (Object.keys(errors) as Array<keyof typeof NEEDS>).map((key) => NEEDS[key]);

  const submit = async () => {
    setSubmitted(true);
    if (missing.length || !place || !threatId || !level) return;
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
      setSent({ id: result.queued ? null : result.result.id, withVideo: Boolean(evidence.video) });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The event was not sent. Try again.');
    } finally {
      setSaving(false);
    }
  };

  const again = () => {
    setEvidence(NO_EVIDENCE);
    setLevel(null);
    setNote('');
    setSubmitted(false);
    setSent(null);
  };

  if (sent) {
    const canAsk = sent.id && threatId === 'animal' && canThreat(role, 'animal', 'preventive.request');
    return (
      <SentScreen
        queued={!sent.id}
        title="Event sent"
        actions={
          <>
            <Button type="button" variant="outline" onClick={again} className="h-12 flex-1 text-sm">
              Report another
            </Button>
            <PrimaryLink to={FIELD_PATHS.home}>Done</PrimaryLink>
          </>
        }
      >
        <p>
          <span className="font-mono text-foreground">{sent.id}</span> is with the Operator now. You can follow it in Activity.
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

  return (
    <form
      noValidate
      className="flex flex-1 flex-col gap-4 animate-in fade-in duration-200"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      {street && (
        <div className="flex items-start gap-2 rounded-lg border border-border bg-card px-3 py-2.5 text-sm text-foreground">
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-severity-high" strokeWidth={1.5} />
          <span>
            Checking <span className="font-semibold">{street.name}</span>. Move the pin to the exact place.
          </span>
        </div>
      )}
      <FieldCard>
        <FieldGroup label="Evidence" hint="Add a photo, a video, or both." error={submitted ? errors.evidence : undefined}>
          <EvidenceCapture value={evidence} onChange={setEvidence} />
          {!online && evidence.video && (
            <p className="flex items-start gap-1.5 text-xs text-status-warning">
              <CloudOff className="mt-0.5 size-3.5 shrink-0" />
              You are offline. Keep this app open until the video is sent, or add a photo too.
            </p>
          )}
        </FieldGroup>
      </FieldCard>

      <FieldCard>
        <FieldGroup label="Where is it?" error={submitted ? errors.location : undefined}>
          <LocationPicker siteId={siteId} value={place} onChange={setPlace} />
        </FieldGroup>
      </FieldCard>

      <FieldCard>
        <div className="space-y-5">
          <FieldGroup label="Threat type" error={submitted ? errors.threat : undefined}>
            <ChipGroup label="Threat type" value={threatId} onChange={setThreatId} options={allowed.map((id) => ({ value: id, label: threatById(id).name, icon: <ThreatIcon threatId={id} className="size-4 shrink-0" /> }))} />
          </FieldGroup>
          <FieldGroup label="How serious is it?" error={submitted ? errors.level : undefined}>
            <div role="radiogroup" aria-label="How serious is it?" className="divide-y divide-border overflow-hidden rounded-lg border border-border">
              {LEVELS.map((option) => (
                <ChoiceRow key={option.value} active={option.value === level} onChoose={() => setLevel(option.value)} title={option.label} detail={option.hint} />
              ))}
            </div>
          </FieldGroup>
        </div>
      </FieldCard>

      <FieldCard>
        <FieldGroup label="Note (optional)" htmlFor="field-note" error={submitted ? errors.note : undefined}>
          <textarea id="field-note" rows={3} maxLength={noteMax} value={note} onChange={(event) => setNote(event.target.value)} placeholder="What did you see?" className={FIELD_TEXTAREA} />
        </FieldGroup>
      </FieldCard>

      {error && <FieldAlert>{error}</FieldAlert>}
      <ActionBar note={stillNeeded(missing)}>
        <SubmitButton saving={saving} savingLabel="Sending...">
          Send event
        </SubmitButton>
      </ActionBar>
    </form>
  );
}
