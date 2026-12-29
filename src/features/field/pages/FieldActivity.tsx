import { useSearchParams } from 'react-router-dom';
import { CloudOff, History } from 'lucide-react';
import { SegmentedRadio } from '@/components/common/SegmentedRadio';
import { formatEventDate } from '@/lib/dateTime';
import { useFieldActions } from '../actions';
import { Button } from '@/components/ui/button';
import { FIELD_MESSAGES } from '../config';
import { useSent } from '../hooks';
import { EmptyNote, ListRow, RowList, SentPill } from '../parts';
import type { ActivityFilter } from '../paths';
import { queueStore } from '../queueStore';
import { sentOfKind } from '../rules';
import { SentRow } from '../SentRow';

const FILTERS: ReadonlyArray<{ value: ActivityFilter; label: string; kind: 'event' | 'roller' | 'check' | null }> = [
  { value: 'all', label: 'All', kind: null },
  { value: 'events', label: 'Events', kind: 'event' },
  { value: 'rollers', label: 'Rollers', kind: 'roller' },
  { value: 'checks', label: 'Checks', kind: 'check' },
];

/** Everything this person sent, with where each one stands, so nobody has to call to ask. */
export default function FieldActivity() {
  const [params, setParams] = useSearchParams();
  const sent = useSent();
  const { online, pending, syncing, syncNow } = useFieldActions();
  const filter = FILTERS.find((item) => item.value === params.get('show')) ?? FILTERS[0];
  const shown = sentOfKind(sent, filter.kind);
  const refused = filter.value === 'all' ? pending.filter((item) => item.error) : [];

  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      <div className="sr-only" role="status" aria-live="polite">{`${shown.length} ${shown.length === 1 ? 'item' : 'items'}.`}</div>
      <SegmentedRadio label="Activity" options={FILTERS} value={filter.value} onChange={(next) => setParams(next === 'all' ? {} : { show: next }, { replace: true })} className="h-12 w-full [&>button]:flex-1 [&>button]:px-1 [&>button]:text-sm" />
      {pending.length > 0 && filter.value === 'all' && (
        <RowList label="Saved on this device">
          {pending.map((item) => (
            <ListRow key={item.id} to={null} icon={<CloudOff className="size-4" strokeWidth={1.5} />} title={item.label} detail={item.error ?? `Saved ${formatEventDate(item.queuedAt)}`} trailing={<SentPill status={FIELD_MESSAGES.pendingSync} tone="returned" />} />
          ))}
        </RowList>
      )}
      {refused.map((item) => (
        <div key={item.id} role="alert" className="flex flex-wrap items-center gap-2 rounded-lg border border-status-warning-border bg-status-warning-tint px-3 py-2.5 text-sm text-foreground">
          <p className="min-w-48 flex-1">
            <span className="font-semibold">{item.label}</span> was not accepted.
          </p>
          <Button type="button" variant="outline" disabled={syncing} onClick={() => queueStore.remove(item.id)} className="h-11 px-4 text-sm">
            Delete
          </Button>
          <Button type="button" disabled={!online || syncing} onClick={() => void syncNow()} className="h-11 px-4 text-sm">
            {syncing ? 'Sending...' : 'Try again'}
          </Button>
        </div>
      ))}
      {shown.length ? (
        <RowList label="Activity">
          {shown.map((item) => (
            <SentRow key={item.id} item={item} />
          ))}
        </RowList>
      ) : (
        <EmptyNote icon={<History className="size-5 text-muted-foreground" strokeWidth={1.5} />} title="Nothing sent yet">
          Press Create to report an event, request a roller or record an observation. You can follow it here.
        </EmptyNote>
      )}
    </div>
  );
}
