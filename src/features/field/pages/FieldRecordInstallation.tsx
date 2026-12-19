import { useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { Minus, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAppContext } from '@/contexts/AppContext';
import { useToast } from '@/contexts/ToastContext';
import { canTakeAction, todayMyt } from '@/features/preventive/rules';
import { usePreventive } from '@/features/preventive/store';
import type { InstallationRequest } from '@/features/preventive/types';
import { getServerNow } from '@/lib/dateTime';
import { getRoleFromAccountLabel } from '@/lib/permissions';
import { useFieldActions } from '../actions';
import { FIELD_CFG } from '../config';
import { FieldAlert, FieldCard, FieldGroup, PhotoCapture, QueuedNotice, SpanPicker } from '../parts';
import { FIELD_PATHS } from '../paths';
import { splitLength, validateInstallation } from '../rules';

const numberOrNull = (text: string) => {
  const value = Number(text.replace(',', '.'));
  return text.trim() && Number.isFinite(value) ? value : null;
};

function RecordForm({ request }: { request: InstallationRequest }) {
  const navigate = useNavigate();
  const { addToast } = useToast();
  const { sendInstallation } = useFieldActions();
  const [before, setBefore] = useState<string | null>(null);
  const [after, setAfter] = useState<string | null>(null);
  const [span, setSpan] = useState<{ id: string; lat: number; lng: number } | null>(null);
  const [rollers, setRollers] = useState('1');
  const [length, setLength] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [queued, setQueued] = useState(false);

  const spanId = span?.id ?? request.cableId ?? null;
  const rollerCount = numberOrNull(rollers);
  const lengthM = numberOrNull(length);
  const errors = validateInstallation({ spanId, rollerCount, protectedLengthM: lengthM, photoBefore: before, photoAfter: after });
  const parts = rollerCount && lengthM && !errors.rollers && !errors.length ? splitLength(lengthM, rollerCount) : [];
  const step = (delta: number) => setRollers(String(Math.min(FIELD_CFG.maxRollers, Math.max(1, (rollerCount ?? 0) + delta))));

  const submit = async () => {
    setSubmitted(true);
    if (Object.keys(errors).length || !spanId || !rollerCount || !lengthM || !before || !after) return;
    setSaving(true);
    setError(null);
    try {
      const place = span ?? { lat: request.lat, lng: request.lng };
      const result = await sendInstallation(
        { requestId: request.id, siteId: request.siteId, cableId: spanId, lat: place.lat, lng: place.lng, installedAt: todayMyt(getServerNow()), rollerCount, lengthM, photosBefore: [before], photosAfter: [after] },
        `Record installation ${request.id}`,
      );
      if (result.queued) {
        setQueued(true);
        return;
      }
      addToast('success', `${request.id} terpasang: ${result.result.rollerCodes.join(', ')}. Span masuk Protected cables.`);
      navigate(FIELD_PATHS.span(spanId), { replace: true });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Instalasi belum tersimpan. Coba lagi.');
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
        <p className="text-sm font-semibold text-foreground">
          <span className="font-mono">{request.id}</span> untuk <span className="font-mono">{request.event.id}</span>
        </p>
        <p className="text-xs text-muted-foreground">
          Jadwal <span className="font-mono tabular-nums">{request.plannedFor}</span>
          {request.assignedTeam ? ` · ${request.assignedTeam}` : ''}. Menyimpan form ini menyelesaikan request dan menambah roller ke Protected cables.
        </p>
      </FieldCard>
      {queued && <QueuedNotice what="Instalasi ini" />}
      {error && <FieldAlert>{error}</FieldAlert>}

      <FieldCard>
        <FieldGroup label="Foto sebelum dan sesudah" error={submitted ? errors.photos : undefined}>
          <div className="grid grid-cols-2 gap-3">
            <PhotoCapture label="Sebelum" value={before} onChange={setBefore} compact />
            <PhotoCapture label="Sesudah" value={after} onChange={setAfter} compact />
          </div>
        </FieldGroup>
      </FieldCard>

      <FieldCard>
        <FieldGroup label="Cable span" hint="Mulai dari span request. Ketuk span lain bila roller dipasang di tempat berbeda." error={submitted ? errors.span : undefined}>
          <SpanPicker siteId={request.siteId} place={{ lat: request.lat, lng: request.lng }} value={spanId} onChange={(id, point) => setSpan({ id, ...point })} />
        </FieldGroup>
      </FieldCard>

      <FieldCard>
        <div className="grid grid-cols-2 gap-3">
          <FieldGroup label="Jumlah roller" htmlFor="rollers" error={submitted ? errors.rollers : undefined}>
            <div className="flex items-center gap-1.5">
              <Button type="button" variant="outline" size="icon" aria-label="Kurangi roller" onClick={() => step(-1)} className="size-11 shrink-0">
                <Minus className="size-4" />
              </Button>
              <input
                id="rollers"
                inputMode="numeric"
                value={rollers}
                onChange={(event) => setRollers(event.target.value.replace(/\D/g, ''))}
                className="h-11 w-full min-w-0 rounded-lg border border-input bg-background px-2 text-center font-mono text-sm tabular-nums text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              />
              <Button type="button" variant="outline" size="icon" aria-label="Tambah roller" onClick={() => step(1)} className="size-11 shrink-0">
                <Plus className="size-4" />
              </Button>
            </div>
          </FieldGroup>
          <FieldGroup label="Panjang terlindungi (m)" htmlFor="length" error={submitted ? errors.length : undefined}>
            <input
              id="length"
              inputMode="decimal"
              value={length}
              onChange={(event) => setLength(event.target.value)}
              placeholder="28"
              className="h-11 w-full rounded-lg border border-input bg-background px-3 font-mono text-sm tabular-nums text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </FieldGroup>
        </div>
        {parts.length > 0 && <p className="mt-3 text-xs text-muted-foreground">{`Disimpan sebagai ${parts.length} roller: ${parts.map((part) => `${part} m`).join(', ')}.`}</p>}
      </FieldCard>

      <Button type="submit" disabled={saving} className="h-11 w-full text-sm font-semibold">
        {saving ? 'Menyimpan...' : 'Simpan instalasi'}
      </Button>
    </form>
  );
}

/** Record the rollers a team installed for an approved request. Saving completes the request. */
export default function FieldRecordInstallation() {
  const { requestId } = useParams();
  const role = getRoleFromAccountLabel(useAppContext().accountLabel);
  const request = usePreventive().requests.find((item) => item.id === requestId);
  if (!request) return <Navigate to={FIELD_PATHS.schedule} replace />;
  if (request.stage !== 'Approved' || !canTakeAction(role, request, 'record')) return <Navigate to={FIELD_PATHS.request(request.id)} replace />;
  return <RecordForm key={request.id} request={request} />;
}
