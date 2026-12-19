import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Plus, Send } from 'lucide-react';
import { SegmentedRadio } from '@/components/common/SegmentedRadio';
import { EMPTY_VALUE } from '@/lib/utils';
import { REQUEST_SOURCE_LABEL } from '@/features/preventive/config';
import { StageBadge } from '@/features/preventive/StageBadge';
import { usePreventive } from '@/features/preventive/store';
import type { InstallationRequest } from '@/features/preventive/types';
import { formatEventDate } from '@/lib/dateTime';
import { useFieldActions } from '../actions';
import { useFieldSiteId, useSession } from '../hooks';
import { FIELD_PATHS } from '../paths';

type Filter = 'open' | 'mine' | 'all';

/** A request row: id, stage, source and the event it came from. */
export function RequestRow({ request }: { request: InstallationRequest }) {
  return (
    <Link to={FIELD_PATHS.request(request.id)} className="flex min-h-16 items-center gap-3 px-3 py-2.5 hover:bg-muted focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary">
      <span className="min-w-0 flex-1 space-y-1">
        <span className="flex items-center gap-2">
          <span className="font-mono text-sm font-semibold text-foreground">{request.id}</span>
          <StageBadge stage={request.stage} />
        </span>
        <span className="block truncate text-xs text-muted-foreground">
          {request.source ? REQUEST_SOURCE_LABEL[request.source] : EMPTY_VALUE} · <span className="font-mono">{request.event.id}</span> · {formatEventDate(request.requestedAt)}
        </span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
    </Link>
  );
}

/** Roller requests of Animal and rodent at the site, newest first, with the ones waiting to sync. */
export default function FieldRequests() {
  const siteId = useFieldSiteId();
  const { actualUser } = useSession();
  const me = actualUser?.name ?? '';
  const { requests } = usePreventive();
  const { pending } = useFieldActions();
  const [filter, setFilter] = useState<Filter>('open');
  const shown = useMemo(
    () =>
      requests
        .filter((item) => item.threatId === 'animal' && item.siteId === siteId && (filter === 'all' || (filter === 'mine' ? item.requestedBy === me : item.stage === 'Requested' || item.stage === 'Approved')))
        .sort((a, b) => b.requestedAt.localeCompare(a.requestedAt)),
    [requests, siteId, filter, me],
  );
  const waiting = pending.filter((item) => item.kind === 'request');

  return (
    <div className="space-y-3 animate-in fade-in duration-200">
      <Link to={FIELD_PATHS.newRequest} className="flex h-11 w-full items-center md:w-auto md:px-5 justify-center gap-1.5 rounded-lg bg-primary text-sm font-semibold text-primary-foreground shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <Plus className="size-4" strokeWidth={2} />
        Request roller
      </Link>
      <SegmentedRadio
        label="Request yang tampil"
        options={[
          { value: 'open', label: 'Berjalan' },
          { value: 'mine', label: 'Request saya' },
          { value: 'all', label: 'Semua' },
        ]}
        value={filter}
        onChange={setFilter}
        className="h-11 w-full"
      />
      {waiting.length > 0 && (
        <ul className="divide-y divide-border overflow-hidden rounded-xl border border-status-warning-border bg-status-warning-tint">
          {waiting.map((item) => (
            <li key={item.id} className="flex min-h-11 items-center gap-2 px-3 py-2 text-xs text-foreground">
              <Send className="size-4 shrink-0 text-status-warning" strokeWidth={1.5} />
              <span className="min-w-0 flex-1 truncate">{item.label}</span>
              <span className="shrink-0 text-status-warning">{item.error ?? 'Menunggu sinkron'}</span>
            </li>
          ))}
        </ul>
      )}
      {shown.length ? (
        <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card shadow-xs">
          {shown.map((request) => (
            <RequestRow key={request.id} request={request} />
          ))}
        </div>
      ) : (
        <p className="rounded-xl border border-dashed border-border px-4 py-10 text-center text-xs text-muted-foreground">{filter === 'mine' ? 'Kamu belum membuat request di site ini.' : 'Belum ada request yang berjalan di site ini.'}</p>
      )}
    </div>
  );
}
