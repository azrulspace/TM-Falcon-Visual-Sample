import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, AlertTriangle, Check, ChevronRight, ClipboardList, Gauge, ImageIcon, MapPin, ShieldCheck } from 'lucide-react';
import { AccessDenied } from '@/components/common/AccessDenied';
import { DiscardChangesDialog } from '@/components/common/DiscardChangesDialog';
import { SelectInput, TextAreaField, TextField } from '@/components/common/FormFields';
import { InlineNote } from '@/components/common/InlineNote';
import { PriorityBadge } from '@/components/common/PriorityBadge';
import { ResponsiveDialogContent } from '@/components/common/ResponsiveDialogContent';
import { Button } from '@/components/ui/button';
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import { useAppContext } from '@/contexts/AppContext';
import { useEvents } from '@/contexts/EventsContext';
import { useToast } from '@/contexts/ToastContext';
import { PROTECTION_CABLE_CODE } from '@/features/assets/config';
import { cableLine } from '@/features/assets/geometry';
import { useAssetsSnapshot, useCategories } from '@/features/assets/hooks';
import { LineMap } from '@/features/assets/LineMap';
import { readCategoryColour } from '@/features/assets/palette';
import { EvidencePicker } from '@/features/manualEvents/EvidencePicker';
import { MANUAL_EVENT_CFG, MANUAL_EVENT_MESSAGES } from '@/features/manualEvents/config';
import { canCreateManualEvent, findPossibleDuplicates, validateManualEvent } from '@/features/manualEvents/rules';
import { manualEventsStore } from '@/features/manualEvents/store';
import { fromMytInput, toMytInput } from '@/features/manualEvents/time';
import type { ManualEventField, ManualEventInput, ManualLevel } from '@/features/manualEvents/types';
import { useSites } from '@/features/sites/hooks';
import { THREAT_TAG_IDS, THREATS } from '@/features/threats/config';
import { isThreatId } from '@/features/threats/rules';
import { ThreatIcon } from '@/features/threats/ThreatIcon';
import { formatEventDate, getServerNow } from '@/lib/dateTime';
import { getRoleFromAccountLabel } from '@/lib/permissions';
import { cn, EMPTY_VALUE } from '@/lib/utils';

const LEVELS: ManualLevel[] = ['Low', 'Medium', 'High'];
const FIELD_LABELS: Record<ManualEventField, string> = {
  siteId: 'Site',
  location: 'Location',
  tagIds: 'Tags',
  happenedAt: 'When it happened',
  reportedAt: 'When it was reported',
  description: 'Description',
  level: 'Risk level',
  photo: 'Photo',
  video: 'Video',
};

function Card({ title, icon: Icon, step, children }: { title: string; icon: typeof MapPin; step: number; children: React.ReactNode }) {
  return (
    <section aria-label={title} className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
      <div className="flex items-center gap-2 border-b border-border px-4 py-3">
        <span className="flex size-6 items-center justify-center rounded-full bg-muted font-mono text-xs font-semibold text-foreground">{step}</span>
        <Icon className="size-4 text-primary" strokeWidth={1.5} />
        <h2 className="text-sm font-semibold text-foreground">{title}</h2>
      </div>
      <div className="flex flex-col gap-4 p-4 text-xs">{children}</div>
    </section>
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
  const { accountLabel, selectedSite } = useAppContext();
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
    siteId: (params.get('site') && usableSites.find((site) => site.id === params.get('site'))?.id) || usableSites.find((site) => site.name === selectedSite)?.id || usableSites[0]?.id || '',
    lat: null,
    lng: null,
    tagIds: isThreatId(prefillThreat) ? [THREAT_TAG_IDS[prefillThreat]] : [],
    happenedAt: '',
    reportedAt: new Date(Math.floor(now.getTime() / 60_000) * 60_000).toISOString(),
    description: '',
    level: null,
    acknowledge: false,
    photo: null,
    video: null,
  }));
  const [input, setInput] = useState<ManualEventInput>(initial);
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
  const dirty = JSON.stringify({ ...input, reportedAt: '' }) !== JSON.stringify({ ...initial, reportedAt: '' });

  const fdcblColour = getCategory(PROTECTION_CABLE_CODE)?.colour;
  const lines = useMemo(
    () =>
      snapshot.cables
        .filter((cable) => !cable.deleted && cable.siteId === input.siteId && cable.categoryCode === PROTECTION_CABLE_CODE)
        .map((cable) => ({ id: cable.id, points: cableLine(cable, getSite(cable.homeSiteId) ?? getSite(cable.siteId)!), colour: readCategoryColour(fdcblColour), width: 2.5 })),
    [snapshot.cables, input.siteId, getSite, fdcblColour],
  );
  const marker = useMemo(() => (input.lat !== null && input.lng !== null ? { lat: input.lat, lng: input.lng, colour: '' } : null), [input.lat, input.lng]);
  const focus = site ? { lat: site.lat, lng: site.lng, zoom: 15 } : null;

  if (!canCreateManualEvent(role)) return <AccessDenied pageTitle="Create event" message={MANUAL_EVENT_MESSAGES.forbidden} />;

  const leave = () => navigate(sessionStorage.getItem('last_inbox_url') || '/events');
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

  const toggleTag = (tagId: string) => set({ tagIds: input.tagIds.includes(tagId) ? input.tagIds.filter((id) => id !== tagId) : [...input.tagIds, tagId] });
  const chosenThreats = THREATS.filter((threat) => input.tagIds.includes(THREAT_TAG_IDS[threat.id]));

  return (
    <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-6 animate-in fade-in duration-200">
      <header className="flex flex-col gap-2">
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <Link to="/overview" className="hover:text-foreground">
            Falcon
          </Link>
          <ChevronRight className="size-3" />
          <Link to="/events" className="hover:text-foreground">
            Events
          </Link>
          <ChevronRight className="size-3" />
          <span className="font-semibold text-foreground">Create event</span>
        </nav>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Create event</h1>
        <p className="max-w-3xl text-xs text-muted-foreground">
          Record an incident reported by people, not cameras. It becomes a normal event with the source Manual, and follows the same acknowledge, tag, dismiss and case flow.
        </p>
      </header>

      {!manualEventsStore.available && <InlineNote variant="neutral">{MANUAL_EVENT_MESSAGES.notAvailable}</InlineNote>}

      {submitted && Object.keys(errors).length > 0 && (
        <div ref={alertRef} tabIndex={-1} role="alert" className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2.5 text-xs text-destructive focus:outline-none">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <div>
            <p className="font-semibold">Save is blocked. Fix these fields:</p>
            <p>{Object.keys(errors).map((field) => FIELD_LABELS[field as ManualEventField]).join(', ')}.</p>
          </div>
        </div>
      )}
      {serverError && (
        <div role="alert" className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2.5 text-xs text-destructive">
          <AlertCircle className="size-4 shrink-0" />
          {serverError}
        </div>
      )}

      <form id="create-event-form" noValidate onSubmit={submit} className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-5 xl:col-span-8">
          <Card title="Location" icon={MapPin} step={1}>
            <SelectInput
              label="Site"
              value={input.siteId}
              error={visible('siteId')}
              onChange={(siteId) => set({ siteId, lat: null, lng: null })}
              hint="The map centres on the site and shows its distribution cables (FDCBL)."
              options={usableSites.map((entry) => ({ value: entry.id, label: entry.name }))}
            />
            <div className="flex flex-col gap-2">
              <span className="text-xs font-semibold text-foreground">Where it happened</span>
              <LineMap
                label="Site map: click where the event happened"
                lines={lines}
                fitKey={input.siteId}
                focus={focus}
                marker={marker}
                onPickPoint={(point) => set({ lat: point.lat, lng: point.lng })}
                onMoveMarker={(point) => set({ lat: point.lat, lng: point.lng })}
                className={cn('h-96', visible('location') && 'border-destructive')}
              />
              <div className="grid grid-cols-2 gap-3">
                <TextField label="Latitude" value={input.lat === null ? '' : input.lat.toFixed(6)} onChange={() => undefined} disabled hint="Fills in from the pin." />
                <TextField label="Longitude" value={input.lng === null ? '' : input.lng.toFixed(6)} onChange={() => undefined} disabled />
              </div>
              {visible('location') ? (
                <p role="alert" className="text-xs text-destructive">
                  {visible('location')}
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">Click the map to place the pin, then drag it to adjust.</p>
              )}
            </div>
          </Card>

          <Card title="What was reported" icon={ClipboardList} step={2}>
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 text-xs font-semibold text-foreground">Tags</legend>
              <div role="group" aria-label="Tags" className="flex flex-wrap gap-2">
                {THREATS.map((threat) => {
                  const tagId = THREAT_TAG_IDS[threat.id];
                  const on = input.tagIds.includes(tagId);
                  return (
                    <button
                      key={threat.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggleTag(tagId)}
                      className={cn(
                        'flex h-9 items-center gap-2 rounded-full border px-3.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary',
                        on ? 'border-primary bg-primary font-semibold text-primary-foreground' : 'border-border bg-card text-foreground hover:bg-muted',
                      )}
                    >
                      {on ? <Check className="size-3.5" /> : <ThreatIcon threatId={threat.id} className="size-3.5" />}
                      {threat.name}
                    </button>
                  );
                })}
              </div>
              {visible('tagIds') ? (
                <p role="alert" className="text-xs text-destructive">
                  {visible('tagIds')}
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">Choose one or more. The first tag sets the threat page the event appears on.</p>
              )}
            </fieldset>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <TextField
                label="When it happened (MYT)"
                type="datetime-local"
                max={toMytInput(now)}
                value={input.happenedAt ? toMytInput(new Date(input.happenedAt)) : ''}
                onChange={(value) => set({ happenedAt: fromMytInput(value) })}
                error={visible('happenedAt')}
              />
              <TextField
                label="When it was reported (MYT)"
                type="datetime-local"
                max={toMytInput(now)}
                value={input.reportedAt ? toMytInput(new Date(input.reportedAt)) : ''}
                onChange={(value) => set({ reportedAt: fromMytInput(value) })}
                error={visible('reportedAt')}
                hint="Not before the time it happened."
              />
            </div>
            <TextAreaField
              label="Description"
              value={input.description}
              onChange={(description) => set({ description })}
              rows={4}
              error={visible('description') ?? (input.description.length > MANUAL_EVENT_CFG.descriptionMaxLength ? errors.description : undefined)}
              counter={`${input.description.length} / ${MANUAL_EVENT_CFG.descriptionMaxLength}`}
              hint="What was reported, by whom and what was seen. The first sentence becomes the event activity."
            />
          </Card>

          <Card title="Risk level" icon={Gauge} step={3}>
            <div role="radiogroup" aria-label="Risk level" className="flex flex-wrap gap-2">
              {LEVELS.map((level) => (
                <button
                  key={level}
                  type="button"
                  role="radio"
                  aria-checked={input.level === level}
                  onClick={() => set({ level })}
                  className={cn(
                    'flex h-9 min-w-24 items-center justify-center rounded-lg border px-4 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary',
                    input.level === level ? 'border-primary bg-primary font-semibold text-primary-foreground' : 'border-border bg-card text-foreground hover:bg-muted',
                  )}
                >
                  {level}
                </button>
              ))}
            </div>
            {visible('level') ? (
              <p role="alert" className="text-xs text-destructive">
                {visible('level')}
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">No AI assessment runs on a manual event. The level you choose is its level, and counts in High risk.</p>
            )}
          </Card>

          <Card title="Evidence" icon={ImageIcon} step={4}>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <EvidencePicker kind="photo" value={input.photo} error={visible('photo')} onChange={(photo) => set({ photo })} />
              <EvidencePicker kind="video" value={input.video} error={visible('video')} onChange={(video) => set({ video })} />
            </div>
            <p className="text-xs text-muted-foreground">Stored with the same evidence records as camera evidence. Evidence cannot be added after save.</p>
          </Card>

          <Card title="Acknowledge" icon={ShieldCheck} step={5}>
            <label className="flex items-start justify-between gap-4">
              <span className="flex flex-col gap-0.5">
                <span className="text-xs font-semibold text-foreground">Acknowledge on create</span>
                <span className="text-xs text-muted-foreground">Saves the event as acknowledged by you, in the same save. Off: the event starts unacknowledged.</span>
              </span>
              <Switch checked={input.acknowledge} onCheckedChange={(acknowledge) => set({ acknowledge: Boolean(acknowledge) })} aria-label="Acknowledge on create" />
            </label>
          </Card>
        </div>

        <aside className="flex min-w-0 flex-col gap-5 xl:sticky xl:top-6 xl:col-span-4">
          <section aria-label="Summary" className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
            <div className="border-b border-border px-4 py-3">
              <h2 className="text-sm font-semibold text-foreground">Summary</h2>
            </div>
            <dl className="flex flex-col divide-y divide-border text-xs">
              {[
                ['Source', 'Manual'],
                ['Device', 'No device'],
                ['Site', site?.name ?? EMPTY_VALUE],
                ['Location', input.lat !== null && input.lng !== null ? `${input.lat.toFixed(6)}, ${input.lng.toFixed(6)}` : EMPTY_VALUE],
                ['Happened', input.happenedAt ? `${formatEventDate(input.happenedAt)} MYT` : EMPTY_VALUE],
                ['Reported', input.reportedAt ? `${formatEventDate(input.reportedAt)} MYT` : EMPTY_VALUE],
                ['Evidence', [input.photo && 'Photo', input.video && 'Video'].filter(Boolean).join(' and ') || 'None'],
                ['Status on save', input.acknowledge ? 'Acknowledged' : 'New'],
              ].map(([label, value]) => (
                <div key={label} className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className={cn('text-right text-foreground', label === 'Location' && 'font-mono')}>{value}</dd>
                </div>
              ))}
              <div className="flex items-center justify-between gap-3 px-4 py-2.5">
                <dt className="text-muted-foreground">Tags</dt>
                <dd className="text-right text-foreground">{chosenThreats.map((threat) => threat.name).join(', ') || EMPTY_VALUE}</dd>
              </div>
              <div className="flex items-center justify-between gap-3 px-4 py-2.5">
                <dt className="text-muted-foreground">Risk level</dt>
                <dd>{input.level ? <PriorityBadge priority={input.level} size="sm" /> : <span className="text-muted-foreground">{EMPTY_VALUE}</span>}</dd>
              </div>
            </dl>
          </section>

          <section aria-label="Duplicate check" className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
            <div className="flex items-center gap-1.5 border-b border-border px-4 py-3">
              <AlertTriangle className={cn('size-4', duplicates.length ? 'text-status-warning' : 'text-muted-foreground')} strokeWidth={1.5} />
              <h2 className="text-sm font-semibold text-foreground">Duplicate check</h2>
            </div>
            <div className="flex flex-col gap-2 p-4 text-xs">
              <p className="text-muted-foreground">
                Events within {site?.groupingDistanceM ?? EMPTY_VALUE} m and {site?.relatedWindowMin ?? EMPTY_VALUE} minutes of the point and the time it happened (the site grouping settings).
              </p>
              {input.lat === null || !input.happenedAt ? (
                <p className="text-muted-foreground">Place the pin and enter when it happened to check.</p>
              ) : duplicates.length ? (
                <ul className="flex flex-col gap-1.5">
                  {duplicates.slice(0, 5).map((item) => (
                    <li key={item.id} className="flex items-center justify-between gap-2 rounded-md border border-status-warning-border bg-status-warning-tint px-2.5 py-1.5">
                      <Link to={`/events/${item.id}`} target="_blank" className="font-mono font-semibold text-foreground hover:underline">
                        {item.id}
                      </Link>
                      <span className="text-muted-foreground">
                        {item.distanceM} m · {item.minutesApart} min apart
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-foreground">No events nearby at that time.</p>
              )}
            </div>
          </section>
        </aside>
      </form>

      <div className="sticky bottom-0 z-20 -mx-4 -mb-4 border-t border-border bg-card lg:-mx-6 lg:-mb-6">
        <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-3 px-4 py-3 lg:px-6">
          <span className="text-xs text-muted-foreground">{dirty ? 'Not saved yet.' : 'Nothing entered yet.'}</span>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" onClick={cancel} className="h-9 px-3.5 text-xs">
              Cancel
            </Button>
            <Button type="submit" form="create-event-form" disabled={saving || !manualEventsStore.available} className="h-9 px-4 text-xs font-semibold">
              {saving ? 'Creating...' : 'Create event'}
            </Button>
          </div>
        </div>
      </div>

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
