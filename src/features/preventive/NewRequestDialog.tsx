import { useEffect, useMemo, useState } from 'react';
import { SelectInput, TextAreaField } from '@/components/common/FormFields';
import { ResponsiveDialogContent } from '@/components/common/ResponsiveDialogContent';
import { Button } from '@/components/ui/button';
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/contexts/ToastContext';
import { PROTECTION_CABLE_CODE } from '@/features/assets/config';
import { useAssetsSnapshot } from '@/features/assets/store';
import { useSites } from '@/features/sites/hooks';
import type { FalconEvent } from '@/data/events';
import type { ThreatId } from '@/features/threats/types';
import { PREVENTIVE_CFG } from './config';
import { PreventiveError } from './localAdapter';
import { validateNewRequest } from './rules';
import { preventiveApi } from './store';

/**
 * New installation request (step 1 of the agreed flow, field team): the cable span that needs
 * rollers, why, and the event that shows it when there is one.
 */
export function NewRequestDialog({
  open,
  onOpenChange,
  threatId,
  siteIds,
  events,
  sourceEventId,
  initialCableCode,
  initialReason,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  threatId: ThreatId;
  siteIds: string[];
  events: FalconEvent[];
  sourceEventId?: string | null;
  /** A span chosen elsewhere, for example from a hotspot. */
  initialCableCode?: string | null;
  /** A reason written elsewhere, for example the remark of an inspection. */
  initialReason?: string | null;
  onCreated: (id: string) => void;
}) {
  const { addToast } = useToast();
  const { sites } = useSites();
  const { cables } = useAssetsSnapshot();
  const requested = cables.find((cable) => cable.code === initialCableCode);
  const choices = sites.filter((site) => siteIds.includes(site.id) || site.id === requested?.siteId);
  const [siteId, setSiteId] = useState(choices[0]?.id ?? '');
  const [cableCode, setCableCode] = useState('');
  const [eventId, setEventId] = useState(sourceEventId ?? '');
  const [reason, setReason] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const span = cables.find((cable) => cable.code === initialCableCode);
    setSiteId(span?.siteId ?? choices[0]?.id ?? '');
    setCableCode(span?.code ?? '');
    setEventId(sourceEventId ?? '');
    setReason((initialReason ?? '').slice(0, PREVENTIVE_CFG.reasonMaxLength));
    setSubmitted(false);
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const spans = useMemo(() => cables.filter((cable) => !cable.deleted && cable.siteId === siteId && cable.categoryCode === PROTECTION_CABLE_CODE).sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true })), [cables, siteId]);
  const input = { threatId, siteId, cableCode, lat: null, lng: null, reason, sourceEventId: eventId || null };
  const errors = validateNewRequest(input);

  const submit = async () => {
    setSubmitted(true);
    if (Object.keys(errors).length) return;
    setSaving(true);
    setError(null);
    try {
      const request = await preventiveApi.createRequest(input);
      addToast('success', `Requested installation ${request.id}.`);
      onOpenChange(false);
      onCreated(request.id);
    } catch (caught) {
      setError(caught instanceof PreventiveError ? caught.message : 'Could not save the request. Try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <ResponsiveDialogContent className="sm:max-w-lg">
        <DialogHeader className="border-b border-border pb-3">
          <DialogTitle className="text-sm font-semibold text-foreground">New installation request</DialogTitle>
          <DialogDescription className="text-xs">Ask for rollers on a cable span. An operator approves it and arranges the date; an admin then records the installation.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4 text-xs">
          {error && (
            <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-destructive">
              {error}
            </p>
          )}
          <SelectInput label="Site" value={siteId} onChange={(value) => { setSiteId(value); setCableCode(''); }} options={choices.map((site) => ({ value: site.id, label: site.name }))} />
          <SelectInput
            label="Cable span (FDCBL)"
            value={cableCode}
            onChange={setCableCode}
            error={submitted ? errors.cableCode : undefined}
            options={[{ value: '', label: spans.length ? 'Choose a span' : 'This site has no distribution spans' }, ...spans.map((cable) => ({ value: cable.code, label: `${cable.code}${cable.spanLabel ? ` · ${cable.spanLabel}` : ''}` }))]}
          />
          <SelectInput
            label="Event that shows the need (optional)"
            value={eventId}
            onChange={setEventId}
            options={[{ value: '', label: 'No event' }, ...events.slice(0, 40).map((event) => ({ value: event.id, label: `${event.id} · ${event.type}` }))]}
          />
          <TextAreaField
            label="Why are rollers needed?"
            value={reason}
            onChange={setReason}
            rows={3}
            error={submitted ? errors.reason : undefined}
            counter={`${reason.length} / ${PREVENTIVE_CFG.reasonMaxLength}`}
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} className="h-9 px-3.5 text-xs">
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
