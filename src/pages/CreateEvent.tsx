import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, AlertTriangle, CheckCircle2, ClipboardList, Info, MapPin, Paperclip } from 'lucide-react';
import { AccessDenied } from '@/components/common/AccessDenied';
import { BentoCard } from '@/components/common/Bento';
import { DiscardChangesDialog } from '@/components/common/DiscardChangesDialog';
import { SelectInput, TextAreaField, TextField } from '@/components/common/FormFields';
import { InlineNote } from '@/components/common/InlineNote';
import { ResponsiveDialogContent } from '@/components/common/ResponsiveDialogContent';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useAppContext } from '@/contexts/AppContext';
import { useEvents } from '@/contexts/EventsContext';
import { useToast } from '@/contexts/ToastContext';
import { PROTECTION_CABLE_CODE } from '@/features/assets/config';
import { cableLine } from '@/features/assets/geometry';
import { useAssetsSnapshot, useCategories } from '@/features/assets/hooks';
import { LineMap } from '@/features/assets/LineMap';
import { readImageryCategoryColour } from '@/features/assets/palette';
import { EvidencePicker } from '@/features/manualEvents/EvidencePicker';
import { MANUAL_EVENT_CFG, MANUAL_EVENT_MESSAGES } from '@/features/manualEvents/config';
import { canCreateManualEvent, findPossibleDuplicates, isValidPoint, validateManualEvent } from '@/features/manualEvents/rules';
import { manualEventsStore } from '@/features/manualEvents/store';
import { fromMytInput, toMytInput } from '@/features/manualEvents/time';
import type { ManualEventField, ManualEventInput, ManualLevel } from '@/features/manualEvents/types';
import { useSites } from '@/features/sites/hooks';
import { THREAT_TAG_IDS, THREATS } from '@/features/threats/config';
import { eventListOrigin } from '@/features/threats/eventOrigin';
import { Breadcrumbs } from '@/features/assets/RegisterShell';
import { isThreatId } from '@/features/threats/rules';
import { ThreatIcon } from '@/features/threats/ThreatIcon';
import { useTags } from '@/features/tags/hooks';
import { useUiMode } from '@/hooks/useUiMode';
import { getServerNow } from '@/lib/dateTime';
import { getRoleFromAccountLabel } from '@/lib/permissions';
import { cn } from '@/lib/utils';

/** Same icons and colours as the risk badge of the event. */
const LEVELS: ReadonlyArray<ChoiceOption<ManualLevel>> = [
  { value: 'Low', label: 'Low', chosen: 'border-severity-low bg-severity-low-tint', icon: <Info className="size-4 shrink-0 text-severity-low" strokeWidth={1.5} /> },
  { value: 'Medium', label: 'Medium', chosen: 'border-severity-medium bg-severity-medium-tint', icon: <AlertTriangle className="size-4 shrink-0 text-severity-medium" strokeWidth={1.5} /> },
  { value: 'High', label: 'High', chosen: 'border-severity-high bg-severity-high-tint', icon: <AlertTriangle className="size-4 shrink-0 text-severity-high" strokeWidth={1.5} /> },
];
/** A coordinate as typed: empty is no value, and anything else that is not a number blocks save. */
const coordinate = (text: string) => (text.trim() ? Number(text.trim().replace(',', '.')) : null);
const FIELD_LABELS: Record<ManualEventField, string> = {
  siteId: 'Site',
  location: 'Location',
  tagIds: 'What caused it',
  happenedAt: 'When it happened',
  reportedAt: 'When it was reported',
  description: 'Description',
  level: 'Risk level',
  photo: 'Photo',
  video: 'Video',
};

/** Both times open on the current minute. */
const thisMinute = (now: Date) => new Date(Math.floor(now.getTime() / 60_000) * 60_000).toISOString();

interface ChoiceOption<T extends string> {
  value: T;
  label: string;
  icon: ReactNode;
  /** Frame of the chosen card, when it has a colour of its own. */
  chosen?: string;
}

/** One question with a card per answer. Native radios underneath, so arrow keys and screen readers work. */
function ChoiceCards<T extends string>({ legend, name, options, value, error, onChange }: { legend: string; name: string; options: ReadonlyArray<ChoiceOption<T>>; value: T | null; error?: string; onChange: (value: T) => void }) {
  const { isTablet } = useUiMode();
  return (
    <fieldset aria-describedby={error ? `${name}-error` : undefined}>
      <legend className="mb-1.5 font-semibold text-foreground">{legend}</legend>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {options.map((option) => {
          const checked = value === option.value;
          return (
            <label
              key={option.value}
              className={cn(
                'flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-foreground transition-colors focus-within:ring-1 focus-within:ring-primary',
                isTablet ? 'min-h-14' : 'min-h-12',
                checked ? (option.chosen ?? 'border-ring bg-segment-active') : error ? 'border-destructive bg-background hover:bg-muted' : 'border-input bg-background hover:bg-muted',
              )}
            >
              <input type="radio" name={name} checked={checked} onChange={() => onChange(option.value)} className="sr-only" />
              <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-md border border-border bg-card">
                {option.icon}
              </span>
              <span className="min-w-0 flex-1 font-semibold">{option.label}</span>
              <span aria-hidden="true" className={cn('flex size-4 shrink-0 items-center justify-center rounded-full border', checked ? 'border-ring' : 'border-border-strong')}>
                {checked && <span className="size-2 rounded-full bg-primary" />}
              </span>
            </label>
          );
        })}
      </div>
      {error && (
        <p id={`${name}-error`} role="alert" className="mt-1.5 text-destructive">
          {error}
        </p>
      )}
    </fieldset>
  );
}

/**
 * Create event page (TFV 358): an operator records an incident reported by people, not cameras.
 * It saves one normal event with origin manual, no device, the site and point from the map, its
 * tags, the chosen risk level, optional evidence and an optional acknowledgement by the creator.
 */
export default function CreateEvent() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { accountLabel } = useAppContext();
  const { isTablet } = useUiMode();
  const { getTag } = useTags();
  const role = getRoleFromAccountLabel(accountLabel);
  const { events, createManualEvent } = useEvents();
  const { addToast } = useToast();
  const { sites, getSite } = useSites();
  const snapshot = useAssetsSnapshot();
  const { getCategory } = useCategories();
  const usableSites = sites.filter((site) => !site.isSystem);
  const prefillThreat = params.get('threat');
  const now = getServerNow();

  const [initial] = useState<ManualEventInput>(() => ({
    siteId: (params.get('site') && usableSites.find((site) => site.id === params.get('site'))?.id) || '',
    lat: null,
    lng: null,
    tagIds: isThreatId(prefillThreat) ? [THREAT_TAG_IDS[prefillThreat]] : [],
    happenedAt: thisMinute(now),
    reportedAt: thisMinute(now),
    description: '',
    level: null,
    acknowledge: false,
    photo: null,
    video: null,
  }));
  const [input, setInput] = useState<ManualEventInput>(initial);
  const [point, setPoint] = useState({ lat: '', lng: '' });
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [confirmDuplicate, setConfirmDuplicate] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const alertRef = useRef<HTMLDivElement>(null);
  const set = (patch: Partial<ManualEventInput>) => {
    setInput((current) => ({ ...current, ...patch }));
    setServerError(null);
  };

  const typePoint = (next: { lat: string; lng: string }) => {
    setPoint(next);
    set({ lat: coordinate(next.lat), lng: coordinate(next.lng) });
  };
  const pickPoint = ({ lat, lng }: { lat: number; lng: number }) => typePoint({ lat: lat.toFixed(6), lng: lng.toFixed(6) });

  useEffect(() => {
    document.title = 'Create event - FALCON';
  }, []);

  const site = getSite(input.siteId);
  const errors = validateManualEvent(input, now, Object.values(THREAT_TAG_IDS));
  const visible = (field: ManualEventField) => (submitted ? errors[field] : undefined);
  const duplicates = useMemo(
    () => (site ? findPossibleDuplicates(events, input, site, getServerNow()) : []),
    [events, input, site],
  );
  const origin = eventListOrigin(sessionStorage.getItem('last_inbox_url'));
  const dirty = JSON.stringify({ ...input, reportedAt: '' }) !== JSON.stringify({ ...initial, reportedAt: '' });

  const fdcblColour = getCategory(PROTECTION_CABLE_CODE)?.colour;
  const lines = useMemo(
    () =>
      snapshot.cables
        .filter((cable) => !cable.deleted && cable.siteId === input.siteId && cable.categoryCode === PROTECTION_CABLE_CODE)
        .map((cable) => ({ id: cable.id, points: cableLine(cable, getSite(cable.homeSiteId) ?? getSite(cable.siteId)!), colour: readImageryCategoryColour(fdcblColour), width: 2.5 })),
    [snapshot.cables, input.siteId, getSite, fdcblColour],
  );
  const marker = useMemo(() => (isValidPoint(input.lat, input.lng) ? { lat: input.lat!, lng: input.lng!, colour: '' } : null), [input.lat, input.lng]);
  const focus = site ? { lat: site.lat, lng: site.lng, zoom: 15 } : null;

  if (!canCreateManualEvent(role)) return <AccessDenied pageTitle="Create event" message={MANUAL_EVENT_MESSAGES.forbidden} />;

  const leave = () => navigate(origin.to);
  const cancel = () => (dirty ? setDiscardOpen(true) : leave());

  const save = async () => {
    setSaving(true);
    setConfirmDuplicate(false);
    try {
      const result = await createManualEvent(input, { name: accountLabel || 'Operator (sample)', role });
      if (!result.ok) {
        setServerError(result.error);
        return;
      }
      addToast('success', `Created ${result.event.id}.`, 'Event created');
      result.warnings.forEach((warning) => addToast('warning', warning));
      navigate(`/events/${result.event.uuid ?? result.event.id}`);
    } finally {
      setSaving(false);
    }
  };

  const submit = (event?: React.FormEvent) => {
    event?.preventDefault();
    setSubmitted(true);
    if (Object.keys(errors).length) {
      setTimeout(() => alertRef.current?.focus(), 30);
      return;
    }
    if (duplicates.length) {
      setConfirmDuplicate(true);
      return;
    }
    void save();
  };

  const tags = THREATS.map((threat) => ({ value: THREAT_TAG_IDS[threat.id], label: getTag(THREAT_TAG_IDS[threat.id])?.name ?? threat.name, icon: <ThreatIcon threatId={threat.id} className="size-4 shrink-0 text-muted-foreground" /> }));
  const missing = Object.keys(errors).map((field) => FIELD_LABELS[field as ManualEventField].toLowerCase());
  const button = isTablet ? 'h-11 px-4 text-sm' : 'h-9 px-4 text-xs';

  return (
    <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-5 animate-in fade-in duration-200">
      <header className="flex flex-col gap-2">
        <Breadcrumbs root={false} items={[...origin.crumbs, { label: 'Create event' }]} />
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Create event</h1>
        <p className="max-w-3xl text-xs text-muted-foreground">
          Record an incident that a person reported. It becomes an event like a camera event, labelled Manual.
        </p>
      </header>

      {!manualEventsStore.available && <InlineNote variant="neutral">{MANUAL_EVENT_MESSAGES.notAvailable}</InlineNote>}

      {submitted && Object.keys(errors).length > 0 && (
        <div ref={alertRef} tabIndex={-1} role="alert" className="flex items-start gap-2 rounded-lg border border-status-offline-border bg-status-offline-tint px-3 py-2.5 text-xs text-destructive focus:outline-hidden">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <div>
            <p className="font-semibold">Save is blocked. Fix these fields:</p>
            <p>{Object.keys(errors).map((field) => FIELD_LABELS[field as ManualEventField]).join(', ')}.</p>
          </div>
        </div>
      )}
      {serverError && (
        <div role="alert" className="flex items-center gap-2 rounded-lg border border-status-offline-border bg-status-offline-tint px-3 py-2.5 text-xs text-destructive">
          <AlertCircle className="size-4 shrink-0" />
          {serverError}
        </div>
      )}

      <form noValidate onSubmit={submit} className="flex flex-col gap-4 text-xs">
        <div className="grid grid-cols-1 items-stretch gap-4 xl:grid-cols-2">
          <BentoCard title="Where it happened" icon={MapPin} description="Choose a site, then click the map or drag the marker.">
            <SelectInput
              label="Site"
              value={input.siteId}
              error={visible('siteId')}
              onChange={(siteId) => {
                setPoint({ lat: '', lng: '' });
                set({ siteId, lat: null, lng: null });
              }}
              options={[{ value: '', label: 'Choose a site' }, ...usableSites.map((entry) => ({ value: entry.id, label: entry.name }))]}
            />
            {site ? (
              <LineMap
                label="Site map: click where the event happened"
                lines={lines}
                fitKey={input.siteId}
                focus={focus}
                marker={marker}
                onPickPoint={pickPoint}
                onMoveMarker={pickPoint}
                className={cn('h-80 xl:h-auto xl:min-h-80 xl:flex-1', visible('location') && 'border-destructive')}
              />
            ) : (
              <div className={cn('flex h-40 flex-col items-center justify-center gap-2 rounded-lg border border-dashed bg-background px-4 text-center text-muted-foreground xl:h-auto xl:min-h-80 xl:flex-1', visible('location') ? 'border-destructive' : 'border-border')}>
                <MapPin className="size-5" strokeWidth={1.5} />
                <p>The site map opens here.</p>
              </div>
            )}
            <div className="grid grid-cols-2 items-start gap-4">
              <TextField label="Latitude" inputMode="decimal" value={point.lat} error={visible('location')} onChange={(lat) => typePoint({ ...point, lat })} />
              <TextField label="Longitude" inputMode="decimal" value={point.lng} onChange={(lng) => typePoint({ ...point, lng })} />
            </div>
          </BentoCard>

          <div className="flex min-w-0 flex-col gap-4">
            <BentoCard title="What happened" icon={ClipboardList} description="The cause decides which threat page lists the event.">
              <ChoiceCards legend="What caused it" name="event-tag" options={tags} value={input.tagIds[0] ?? null} error={visible('tagIds')} onChange={(tagId) => set({ tagIds: [tagId] })} />
              <ChoiceCards legend="Risk level" name="event-level" options={LEVELS} value={input.level} error={visible('level')} onChange={(level) => set({ level })} />
              <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
                <TextField
                  label="When it happened"
                  type="datetime-local"
                  max={toMytInput(now)}
                  value={input.happenedAt ? toMytInput(new Date(input.happenedAt)) : ''}
                  onChange={(value) => set({ happenedAt: fromMytInput(value) })}
                  error={visible('happenedAt')}
                />
                <TextField
                  label="When it was reported"
                  type="datetime-local"
                  max={toMytInput(now)}
                  value={input.reportedAt ? toMytInput(new Date(input.reportedAt)) : ''}
                  onChange={(value) => set({ reportedAt: fromMytInput(value) })}
                  error={visible('reportedAt')}
                />
              </div>
              <TextAreaField
                label="Description (optional)"
                placeholder="What was reported, and by whom."
                value={input.description}
                onChange={(description) => set({ description })}
                rows={3}
                counter={`${input.description.length} of ${MANUAL_EVENT_CFG.descriptionMaxLength}`}
                error={errors.description}
                hint="Its first 100 characters are the activity in the Event inbox and on the map."
              />
            </BentoCard>

            <BentoCard title="Evidence" icon={Paperclip}>
              <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
                <EvidencePicker kind="photo" value={input.photo} error={visible('photo')} onChange={(photo) => set({ photo })} />
                <EvidencePicker kind="video" value={input.video} error={visible('video')} onChange={(video) => set({ video })} />
              </div>
            </BentoCard>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 shadow-xs md:sticky md:bottom-0 md:z-10">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
          <label className={cn('flex w-fit cursor-pointer items-center gap-2 text-foreground', isTablet && 'min-h-11')}>
            <Checkbox checked={input.acknowledge} onCheckedChange={(acknowledge) => set({ acknowledge: acknowledge === true })} />
            Acknowledge this event now
          </label>
          <p role="status" className="flex items-center gap-1.5 text-muted-foreground">
            {missing.length ? (
              <>Still needed: {missing.join(', ')}</>
            ) : (
              <>
                <CheckCircle2 aria-hidden="true" className="size-4 text-status-online" strokeWidth={1.5} />
                Ready to create
              </>
            )}
          </p>
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" onClick={cancel} className={button}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving || !manualEventsStore.available} className={cn('font-semibold', button)}>
              {saving ? 'Creating...' : 'Create event'}
            </Button>
          </div>
        </div>
      </form>

      <Dialog open={confirmDuplicate} onOpenChange={setConfirmDuplicate}>
        <ResponsiveDialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{MANUAL_EVENT_MESSAGES.duplicateTitle}</DialogTitle>
            <DialogDescription>
              {duplicates.length === 1 ? '1 event is' : `${duplicates.length} events are`} within the site grouping distance and time window. It may already be recorded.
            </DialogDescription>
          </DialogHeader>
          <ul className="flex flex-col gap-1.5 text-xs">
            {duplicates.slice(0, 5).map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-2 rounded-md border border-border px-2.5 py-1.5">
                <span className="font-mono font-semibold text-foreground">{item.id}</span>
                <span className="text-muted-foreground">
                  {item.distanceM} m · {item.minutesApart} min apart
                </span>
              </li>
            ))}
          </ul>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmDuplicate(false)} className="h-9 px-3.5 text-xs">
              Cancel
            </Button>
            <Button onClick={() => void save()} disabled={saving} className="h-9 px-4 text-xs font-semibold">
              Create anyway
            </Button>
          </DialogFooter>
        </ResponsiveDialogContent>
      </Dialog>

      <DiscardChangesDialog open={discardOpen} onOpenChange={setDiscardOpen} onDiscard={leave} subject="event" />
    </div>
  );
}
