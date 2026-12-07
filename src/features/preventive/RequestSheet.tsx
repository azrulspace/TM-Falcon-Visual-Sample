import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { TextAreaField, TextField } from '@/components/common/FormFields';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { useToast } from '@/contexts/ToastContext';
import { PROTECTION_TYPE_CODES } from '@/features/assets/config';
import { cableLine, lineMidpoint } from '@/features/assets/geometry';
import { assetsApi, useAssetsSnapshot } from '@/features/assets/store';
import { useSites } from '@/features/sites/hooks';
import { formatEventDate, getServerNow } from '@/lib/dateTime';
import type { UserRole } from '@/lib/permissions';
import { EMPTY_VALUE } from '@/lib/utils';
import { PreventiveError } from './localAdapter';
import { RequestTracker } from './RequestTracker';
import { StageBadge } from './StageBadge';
import { availableActions, nextActor, todayMyt, validateRecord, validateSchedule } from './rules';
import { preventiveApi } from './store';
import type { InstallationRequest, RequestAction } from './types';

/**
 * One installation request: the tracker of the agreed flow, its details, the next step the
 * signed in role may take, and its history. A role that cannot act sees who acts next.
 */
export function RequestSheet({ request, role, eventRoute, onOpenChange }: { request: InstallationRequest | null; role: UserRole; eventRoute: (id: string) => string; onOpenChange: (open: boolean) => void }) {
  const { addToast } = useToast();
  const { getSite } = useSites();
  const { cables } = useAssetsSnapshot();
  const [reason, setReason] = useState('');
  const [date, setDate] = useState('');
  const [length, setLength] = useState('');
  const [installedAt, setInstalledAt] = useState('');
  const [note, setNote] = useState('');
  const [submitted, setSubmitted] = useState<RequestAction | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const today = todayMyt(getServerNow());

  useEffect(() => {
    setReason('');
    setDate(request?.scheduledFor ?? '');
    setLength('');
    setInstalledAt(request?.scheduledFor && request.scheduledFor <= today ? request.scheduledFor : today);
    setNote('');
    setSubmitted(null);
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request?.id, request?.stage]);

  const open = Boolean(request);
  const actions = request ? availableActions(role, request) : [];
  const cable = request ? cables.find((item) => item.code === request.cableCode) : undefined;
  const lengthM = length.trim() === '' ? null : Number(length);
  const scheduleError = validateSchedule(date, today);
  const recordErrors = validateRecord({ lengthM, installedAt }, today);

  const act = async (action: RequestAction) => {
    if (!request) return;
    setSubmitted(action);
    if (action === 'reject' && !reason.trim()) return;
    if (action === 'schedule' && scheduleError) return;
    if (action === 'record' && Object.keys(recordErrors).length) return;
    setSaving(true);
    setError(null);
    try {
      let record;
      if (action === 'record') {
        // The installation record becomes a roller in the asset register when the register accepts it.
        let protectionId: string | null = null;
        // Without a register roller there is no code; the record says so instead of inventing one.
        let rollerCode = '';
        if (assetsApi.available && cable) {
          try {
            const site = getSite(cable.homeSiteId) ?? getSite(cable.siteId);
            const point = site ? lineMidpoint(cableLine(cable, site)) : { lat: 0, lng: 0 };
            const roller = await assetsApi.createProtection({ typeCode: PROTECTION_TYPE_CODES[0], siteId: request.siteId, cableId: cable.id, lat: point.lat, lng: point.lng, lengthM, installedAt, note: note.trim() || `From installation request ${request.id}` });
            protectionId = roller.id;
            rollerCode = roller.code;
          } catch {
            addToast('warning', 'The roller could not be saved in the asset register. The installation record is kept on the request.');
          }
        }
        record = { rollerCode, protectionId, lengthM, installedAt, note };
      }
      const next = await preventiveApi.actOnRequest(request.id, action, { reason, date, record });
      addToast('success', `${next.id}: ${next.stage === 'Rejected' ? 'request rejected' : `moved to ${next.stage}`}.`);
    } catch (caught) {
      setError(caught instanceof PreventiveError ? caught.message : 'Could not save this step. Try again.');
    } finally {
      setSaving(false);
    }
  };

  const site = request ? getSite(request.siteId) : undefined;
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        {request && (
          <div className="flex flex-col gap-5 p-1 text-xs">
            <SheetHeader className="p-0">
              <div className="flex items-center gap-2">
                <SheetTitle className="font-mono text-sm">{request.id}</SheetTitle>
                <StageBadge stage={request.stage} />
              </div>
              <SheetDescription>{nextActor(request.stage)}</SheetDescription>
            </SheetHeader>

            <section aria-label="Steps" className="rounded-xl border border-border bg-card p-4">
              <RequestTracker request={request} />
            </section>

            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-xl border border-border bg-card p-4">
              <div className="col-span-2">
                <dt className="text-muted-foreground">Cable span</dt>
                <dd className="font-mono font-semibold text-foreground">{request.cableCode}{cable?.spanLabel ? ` · ${cable.spanLabel}` : ''}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Site</dt>
                <dd className="text-foreground">{site?.name ?? EMPTY_VALUE}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Event</dt>
                <dd>
                  {request.sourceEventId ? (
                    <Link to={eventRoute(request.sourceEventId)} className="font-mono font-semibold text-link hover:underline">
                      {request.sourceEventId}
                    </Link>
                  ) : (
                    <span className="text-muted-foreground">{EMPTY_VALUE}</span>
                  )}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-muted-foreground">Reason</dt>
                <dd className="whitespace-pre-wrap text-foreground">{request.reason}</dd>
              </div>
              {request.record && (
                <div className="col-span-2">
                  <dt className="text-muted-foreground">Installation record</dt>
                  <dd className="text-foreground">
                    {request.record.protectionId && request.record.rollerCode ? request.record.rollerCode : 'Not in register'} · {request.record.lengthM} m · installed {formatEventDate(`${request.record.installedAt}T09:00:00+08:00`).split(',').slice(0, 2).join(',')}
                    {request.record.note && <span className="block text-muted-foreground">{request.record.note}</span>}
                  </dd>
                </div>
              )}
            </dl>

            {error && (
              <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-destructive">
                {error}
              </p>
            )}

            {actions.length > 0 ? (
              <section aria-label="Next step" className="flex flex-col gap-3 rounded-xl border border-primary/40 bg-card p-4">
                <h3 className="text-sm font-semibold text-foreground">Next step</h3>
                {actions.includes('approve') && (
                  <>
                    <TextAreaField label="Reason, needed to reject" value={reason} onChange={setReason} rows={2} error={submitted === 'reject' && !reason.trim() ? 'Write why the request is rejected.' : undefined} />
                    <div className="flex gap-2">
                      <Button onClick={() => void act('approve')} disabled={saving} className="h-9 flex-1 px-4 text-xs font-semibold">
                        Approve installation
                      </Button>
                      <Button variant="outline" onClick={() => void act('reject')} disabled={saving} className="h-9 px-3.5 text-xs">
                        Reject
                      </Button>
                    </div>
                  </>
                )}
                {actions.includes('schedule') && (
                  <>
                    <TextField label="Installation date" type="date" value={date} onChange={setDate} error={submitted === 'schedule' ? scheduleError : undefined} hint="Today or later." />
                    <Button onClick={() => void act('schedule')} disabled={saving} className="h-9 px-4 text-xs font-semibold">
                      Arrange date
                    </Button>
                  </>
                )}
                {actions.includes('record') && (
                  <>
                    <div className="grid grid-cols-2 gap-3">
                      <TextField label="Installed length (m)" value={length} onChange={setLength} inputMode="decimal" error={submitted === 'record' ? recordErrors.lengthM : undefined} />
                      <TextField label="Installed on" type="date" value={installedAt} onChange={setInstalledAt} error={submitted === 'record' ? recordErrors.installedAt : undefined} />
                    </div>
                    <TextAreaField label="Note (optional)" value={note} onChange={setNote} rows={2} />
                    <Button onClick={() => void act('record')} disabled={saving} className="h-9 px-4 text-xs font-semibold">
                      Insert installation record
                    </Button>
                    <p className="text-muted-foreground">Saves the rollers in the asset register, so they show in Installation records.</p>
                  </>
                )}
                {actions.includes('complete') && (
                  <Button onClick={() => void act('complete')} disabled={saving} className="h-9 px-4 text-xs font-semibold">
                    Complete installation
                  </Button>
                )}
              </section>
            ) : (
              request.stage !== 'Completed' &&
              request.stage !== 'Rejected' && <p className="rounded-xl border border-border bg-muted px-4 py-3 text-muted-foreground">{nextActor(request.stage)}. Your role cannot take this step.</p>
            )}

            <section aria-label="History" className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold text-foreground">History</h3>
              <ol className="flex flex-col divide-y divide-border rounded-xl border border-border bg-card">
                {request.history.map((entry, index) => (
                  <li key={`${entry.at}-${index}`} className="flex flex-col gap-0.5 px-3 py-2">
                    <span className="text-foreground">
                      {entry.action}
                      {entry.note ? `: ${entry.note}` : ''}
                    </span>
                    <span className="text-muted-foreground">
                      {entry.by}, {formatEventDate(entry.at)} MYT
                    </span>
                  </li>
                ))}
              </ol>
            </section>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
