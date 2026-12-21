import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Crosshair, LocateFixed, MapPin, Search, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAppContext } from '@/contexts/AppContext';
import { useToast } from '@/contexts/ToastContext';
import { initialPoles } from '@/data/poles';
import { useAssetsSnapshot } from '@/features/assets/hooks';
import type { ManualLevel } from '@/features/manualEvents/types';
import { useSites } from '@/features/sites/hooks';
import { THREAT_IDS, THREAT_TAG_IDS } from '@/features/threats/config';
import { canViewThreat, threatById } from '@/features/threats/rules';
import type { ThreatId } from '@/features/threats/types';
import { getServerNow } from '@/lib/dateTime';
import { formatCoordinates, formatDistance, haversineDistanceMeters } from '@/lib/geo';
import { getRoleFromAccountLabel } from '@/lib/permissions';
import { cn } from '@/lib/utils';
import { useFieldActions } from '../actions';
import { FIELD_CFG } from '../config';
import { useFieldSiteId } from '../hooks';
import { ChipGroup, FieldAlert, FieldCard, FieldGroup, PhotoCapture, QueuedNotice, SpanPicker } from '../parts';
import { FIELD_PATHS } from '../paths';
import { forecastStreet, streetPlace } from '../place';
import { validateFieldEvent } from '../rules';

type Gps = 'locating' | 'found' | 'denied' | 'unavailable' | 'off';
type Source = 'gps' | 'ai' | 'pole';

/** A GPS point further than this from the site gets a warning. */
const FAR_FROM_SITE_M = 5_000;
const POLE_ROWS = 6;
const LEVELS: ReadonlyArray<{ value: ManualLevel; label: string }> = [
  { value: 'High', label: 'High' },
  { value: 'Medium', label: 'Medium' },
  { value: 'Low', label: 'Low' },
];

const thisMinute = (now: Date) => new Date(Math.floor(now.getTime() / 60_000) * 60_000).toISOString();

/** Poles and distribution points of the site, for a place without GPS. */
function usePlaces(siteId: string) {
  const { assets } = useAssetsSnapshot();
  return useMemo(() => {
    const poles = initialPoles.filter((pole) => pole.siteId === siteId && pole.location && !pole.deletedAt).map((pole) => ({ id: pole.identifier, kind: 'Pole', lat: pole.location!.lat, lng: pole.location!.lng }));
    const points = assets.filter((asset) => !asset.deleted && asset.siteId === siteId && (asset.categoryCode === 'FDP' || asset.categoryCode === 'FDC')).map((asset) => ({ id: asset.code, kind: asset.categoryCode, lat: asset.lat, lng: asset.lng }));
    return [...poles, ...points];
  }, [assets, siteId]);
}

/**
 * Field report: a photo, the place from GPS (or a chosen pole), the threat, the level, an optional
 * cable span and a note. Saving creates an event with the source Field report, which the Event
 * inbox shows to the operators.
 */
export default function FieldCreateEvent() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { addToast } = useToast();
  const { accountLabel, actor } = useAppContext();
  const role = getRoleFromAccountLabel(accountLabel);
  const { sendEvent } = useFieldActions();
  const siteId = useFieldSiteId();
  const site = useSites().getSite(siteId);
  const places = usePlaces(siteId);
  const ai = forecastStreet(params.get('street'));
  const aiPlace = useMemo(() => (ai ? streetPlace(ai.street) : null), [ai]);

  const allowed = useMemo(() => THREAT_IDS.filter((id) => canViewThreat(role, id)), [role]);
  const [photo, setPhoto] = useState<string | null>(null);
  const [gps, setGps] = useState<Gps>(aiPlace ? 'off' : 'locating');
  const [place, setPlace] = useState<{ lat: number; lng: number; source: Source; label?: string } | null>(aiPlace ? { lat: aiPlace.lat, lng: aiPlace.lng, source: 'ai', label: ai!.street.name } : null);
  const [threatId, setThreatId] = useState<ThreatId | null>(ai ? 'animal' : allowed.length === 1 ? allowed[0] : null);
  const [level, setLevel] = useState<ManualLevel | null>(null);
  const [cableId, setCableId] = useState<string | null>(null);
  const [note, setNote] = useState(ai ? `High risk zone ${ai.street.name} from AI assist, 1 year chance ${Math.round(ai.year * 100)}%.` : '');
  const [poleSearch, setPoleSearch] = useState('');
  const [manual, setManual] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [queued, setQueued] = useState(false);

  const locate = () => {
    if (!('geolocation' in navigator)) {
      setGps('unavailable');
      return;
    }
    setGps('locating');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setGps('found');
        setPlace({ lat: position.coords.latitude, lng: position.coords.longitude, source: 'gps' });
      },
      (failure) => setGps(failure.code === failure.PERMISSION_DENIED ? 'denied' : 'unavailable'),
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 30_000 },
    );
  };

  useEffect(() => {
    if (!aiPlace) locate();
    // Asks for the place once when the screen opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const errors = validateFieldEvent({ photo, lat: place?.lat ?? null, lng: place?.lng ?? null, threatId, level, note }, allowed);
  const farM = place && site ? haversineDistanceMeters(place, site) : 0;
  const poleMatches = useMemo(() => {
    const words = poleSearch.trim().toLowerCase();
    const list = words ? places.filter((item) => item.id.toLowerCase().includes(words)) : places;
    return list.slice(0, POLE_ROWS);
  }, [places, poleSearch]);
  const showPoles = manual || gps === 'denied' || gps === 'unavailable' || place?.source === 'pole';

  const submit = async () => {
    setSubmitted(true);
    if (Object.keys(errors).length || !place || !threatId || !level || !photo) return;
    setSaving(true);
    setError(null);
    const now = getServerNow();
    const span = cableId ? ` Cable span ${cableId}.` : '';
    try {
      const result = await sendEvent({
        input: {
          siteId,
          lat: place.lat,
          lng: place.lng,
          tagIds: [THREAT_TAG_IDS[threatId]],
          happenedAt: thisMinute(now),
          reportedAt: thisMinute(now),
          description: `${note.trim() || `Field report ${threatById(threatId).name}.`}${span}`.slice(0, 1000),
          level,
          acknowledge: false,
          photo: { name: `field-${now.getTime()}.jpg`, type: 'image/jpeg', size: Math.round((photo.length * 3) / 4), url: photo },
          video: null,
          reportSource: 'field_report',
        },
        actor: { name: actor.name, role },
      });
      if (result.queued) {
        setQueued(true);
        setPhoto(null);
        setSubmitted(false);
        return;
      }
      addToast('success', `Event ${result.result.id} sent as a Field report.`);
      navigate(FIELD_PATHS.home);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The event was not sent. Try again.');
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
      {queued && <QueuedNotice what="This event" />}
      {error && <FieldAlert>{error}</FieldAlert>}
      {ai && (
        <div className="flex items-start gap-2 rounded-lg border border-status-info-border bg-status-info-tint px-3 py-2 text-xs text-foreground">
          <Sparkles className="mt-0.5 size-4 shrink-0 text-status-info" />
          <span>
            From AI assist: high risk zone <span className="font-semibold">{ai.street.name}</span>. Location filled from cabinet {aiPlace?.cabinet.replace('TPG_', '') ?? ai.street.areas[0]}, change it if needed.
          </span>
        </div>
      )}

      <FieldCard>
        <FieldGroup label="Evidence photo" error={submitted ? errors.photo : undefined}>
          <PhotoCapture label="Take photo" value={photo} onChange={setPhoto} />
        </FieldGroup>
      </FieldCard>

      <FieldCard>
        <FieldGroup label="Location" error={submitted ? errors.location : undefined}>
          <div className="flex items-center gap-3 rounded-lg border border-border bg-muted px-3 py-2">
            {place?.source === 'gps' ? <LocateFixed className="size-4 shrink-0 text-status-online" /> : <Crosshair className="size-4 shrink-0 text-muted-foreground" />}
            <div className="min-w-0 flex-1 text-xs">
              <p className="font-medium text-foreground">
                {gps === 'locating' && !place && 'Finding GPS...'}
                {place?.source === 'gps' && 'GPS found'}
                {place?.source === 'ai' && `Location from AI assist, ${place.label}`}
                {place?.source === 'pole' && `Near ${place.label}`}
                {!place && gps === 'denied' && 'Location permission denied. Choose the nearest pole.'}
                {!place && gps === 'unavailable' && 'GPS is not available. Choose the nearest pole.'}
              </p>
              {place && <p className="font-mono tabular-nums text-muted-foreground">{formatCoordinates(place)}</p>}
            </div>
            <Button type="button" variant="outline" onClick={locate} className="h-11 shrink-0 gap-1.5 px-3 text-sm">
              <LocateFixed className="size-4" />
              GPS
            </Button>
          </div>
          {place && site && farM > FAR_FROM_SITE_M && (
            <p className="text-xs text-status-warning">The location is {formatDistance(farM)} from {site.name}. Check the site in the header, or choose a pole.</p>
          )}
          {!showPoles && (
            <button type="button" onClick={() => setManual(true)} className="h-11 text-xs font-medium text-link hover:text-link-hover">
              Choose a pole
            </button>
          )}
          {showPoles && (
            <div className="space-y-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" strokeWidth={1.5} />
                <input
                  type="search"
                  aria-label="Search pole or distribution point"
                  placeholder="Search pole, FDP or FDC code"
                  value={poleSearch}
                  onChange={(event) => setPoleSearch(event.target.value)}
                  className="h-11 w-full rounded-lg border border-input bg-background pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-hidden focus:ring-1 focus:ring-primary"
                />
              </div>
              <div role="radiogroup" aria-label="Pole" className="divide-y divide-border overflow-hidden rounded-lg border border-border">
                {poleMatches.map((item) => {
                  const active = place?.source === 'pole' && place.label === item.id;
                  return (
                    <button
                      key={`${item.kind}:${item.id}`}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setPlace({ lat: item.lat, lng: item.lng, source: 'pole', label: item.id })}
                      className={cn('flex min-h-11 w-full items-center gap-3 px-3 py-2 text-left hover:bg-muted focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary', active && 'bg-muted')}
                    >
                      <MapPin className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.5} />
                      <span className="min-w-0 flex-1 truncate font-mono text-sm text-foreground">{item.id}</span>
                      <span className="text-xs text-muted-foreground">{item.kind}</span>
                    </button>
                  );
                })}
                {!poleMatches.length && <p className="px-3 py-4 text-center text-xs text-muted-foreground">Nothing matches.</p>}
              </div>
            </div>
          )}
        </FieldGroup>
      </FieldCard>

      <FieldCard>
        <div className="space-y-4">
          <FieldGroup label="Threat type" error={submitted ? errors.threat : undefined}>
            <ChipGroup
              label="Threat type"
              value={threatId}
              onChange={setThreatId}
              options={THREAT_IDS.map((id) => ({ value: id, label: threatById(id).name, disabled: !allowed.includes(id), reason: 'Your role cannot see this threat.' }))}
            />
          </FieldGroup>
          <FieldGroup label="Risk level" error={submitted ? errors.level : undefined}>
            <ChipGroup label="Risk level" value={level} onChange={setLevel} options={LEVELS} />
          </FieldGroup>
        </div>
      </FieldCard>

      <FieldCard>
        <FieldGroup label="Cable span (optional)" hint="Spans nearest to the location. Tap a line on the map or choose from the list.">
          <SpanPicker siteId={siteId} place={place} value={cableId} onChange={(id) => setCableId(id)} />
        </FieldGroup>
      </FieldCard>

      <FieldCard>
        <FieldGroup label="Note" htmlFor="field-note" error={submitted ? errors.note : undefined}>
          <textarea
            id="field-note"
            rows={3}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="What did you see on site?"
            className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-hidden focus:ring-1 focus:ring-primary"
          />
          <p className="text-right font-mono text-xs tabular-nums text-muted-foreground">{`${note.length} / ${FIELD_CFG.noteMaxLength}`}</p>
        </FieldGroup>
      </FieldCard>

      <Button type="submit" disabled={saving} className="h-11 w-full text-sm font-semibold">
        {saving ? 'Sending...' : 'Send event'}
      </Button>
    </form>
  );
}
