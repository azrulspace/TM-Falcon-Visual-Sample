import { CloudOff, SendHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { clockTime, type SentItem } from '../rules';
import { useFieldActions } from '../actions';
import { useSent } from '../hooks';
import { useHasCamera } from '../media';
import { EmptyNote, SentPill } from '../parts';
import { queueStore } from '../queueStore';
import { SentCard, SentRow } from '../SentRow';

const HEADING = 'pb-2 text-sm font-semibold text-foreground';
const LIST = 'divide-y divide-border overflow-hidden rounded-xl border border-border-strong bg-card shadow-xs';

function Group({ title, items }: { title: string; items: SentItem[] }) {
  if (!items.length) return null;
  return (
    <section aria-label={title}>
      <h2 className={HEADING}>{title}</h2>
      <ul className={LIST}>
        {items.map((item) => (
          <SentRow key={item.id} item={item} />
        ))}
      </ul>
    </section>
  );
}

/** Everything this person sent, grouped by who has it now: this device, the person, the Operator, or answered. */
export default function FieldActivity() {
  const sent = useSent();
  const { online, pending, syncing, syncNow } = useFieldActions();
  const refused = pending.some((item) => item.error);
  const camera = useHasCamera();

  return (
    <div className="flex-1 space-y-5 px-4 pb-6 pt-2 animate-in fade-in duration-200 md:px-6 lg:max-w-3xl">
      <div className="sr-only" role="status" aria-live="polite">{`${sent.length} sent, ${pending.length} waiting.`}</div>
      {!online && (
        <div className="flex items-center gap-3 rounded-xl border border-status-warning-border bg-status-warning-tint p-4">
          <CloudOff className="size-7 shrink-0 text-status-warning" strokeWidth={1.5} />
          <div>
            <p className="type-18 font-bold text-foreground">No signal</p>
            <p className="text-sm text-foreground">Keep working. It sends by itself.</p>
          </div>
        </div>
      )}
      {pending.length > 0 && (
        <section aria-label="Still on this device">
          <h2 className={HEADING}>{camera ? 'On this phone' : 'On this device'}</h2>
          <ul className={LIST}>
            {pending.map((item) => (
              <SentCard key={item.id} title={item.label} detail={item.error ?? `Saved at ${clockTime(item.queuedAt)}`} pill={<SentPill status={item.error ? 'Not sent' : syncing ? 'Sending' : 'Waiting to send'} tone="returned" />}>
                {item.error && (
                  <div className="flex gap-2 px-4 pb-4">
                    <Button type="button" disabled={!online || syncing} onClick={() => void syncNow()} className="h-12 flex-1 text-sm">
                      {syncing ? 'Sending...' : 'Try again'}
                    </Button>
                    <Button type="button" variant="outline" disabled={syncing} onClick={() => queueStore.remove(item.id)} className="h-12 flex-1 text-sm">
                      Delete
                    </Button>
                  </div>
                )}
              </SentCard>
            ))}
          </ul>
          {online && !refused && (
            <Button type="button" disabled={syncing} onClick={() => void syncNow()} className="mt-3 h-12 w-full text-sm">
              {syncing ? 'Sending...' : 'Send now'}
            </Button>
          )}
        </section>
      )}
      <Group title="Needs you" items={sent.filter((item) => item.tone === 'returned')} />
      <Group title="Waiting for an answer" items={sent.filter((item) => item.tone === 'waiting')} />
      <Group title="Answered" items={sent.filter((item) => item.tone !== 'returned' && item.tone !== 'waiting')} />
      {!sent.length && !pending.length && (
        <EmptyNote icon={<SendHorizontal className="size-6 text-muted-foreground" strokeWidth={1.5} />} title="Nothing sent yet">
          Press New to report a problem or ask for something. You can follow it here.
        </EmptyNote>
      )}
    </div>
  );
}
