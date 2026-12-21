import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useToast } from '@/contexts/ToastContext';
import { EVENT_SEED_PROFILE } from '@/data/events';
import { EVENTS_CFG, type EventConnectionState, type EventSeedProfile } from '@/data/eventsConfig';
import { runEventChecks, type EventCheck } from '@/data/eventChecks';
import { runEventDetailChecks } from '@/data/eventDetailChecks';
import { runAllThreatChecks } from '@/features/threats/threatChecks';
import { runAllManualEventChecks } from '@/features/manualEvents/manualEventChecks';
import { EVENT_RISK_STORAGE_KEY } from '@/features/eventRisk/config';
import { setEventConnection, useEventConnection } from '@/hooks/useEventConnection';
import { cn } from '@/lib/utils';

const field = 'mt-1 h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs text-foreground focus:outline-hidden focus:ring-2 focus:ring-primary/40';

interface CheckSet {
  id: string;
  button: string;
  run: () => EventCheck[] | Promise<EventCheck[]>;
}

/** Check sets run from Prototype tools: inbox (E1) and event detail (E2). */
export const EVENT_CHECK_SETS: CheckSet[] = [
  { id: 'inbox', button: 'Run event checks', run: () => runEventChecks() },
  { id: 'detail', button: 'Run event detail checks', run: () => runEventDetailChecks() },
  { id: 'threats', button: 'Run threat checks', run: () => runAllThreatChecks() },
  { id: 'manual', button: 'Run manual event checks', run: () => runAllManualEventChecks() },
];

/** Events entries of Prototype tools (E1): seed profile, connection state and the event checks. */
export function EventsTools() {
  const { addToast } = useToast();
  const connection = useEventConnection();
  const [results, setResults] = useState<Record<string, EventCheck[]>>({});

  const switchProfile = (profile: EventSeedProfile) => {
    try {
      window.sessionStorage.setItem(EVENTS_CFG.profileStorageKey, profile);
      // Seed acknowledgements belong to a profile, so the saved levels start again from its seed.
      window.localStorage.removeItem(EVENT_RISK_STORAGE_KEY);
    } catch {
      addToast('error', 'Could not save the seed profile in this browser.');
      return;
    }
    window.location.reload();
  };

  return (
    <section className="space-y-3 border-b border-border px-4 py-3" aria-label="Events">
      <h3 className="text-xs font-semibold text-foreground">Events</h3>
      <div className="grid grid-cols-2 gap-2 text-xs">
        <label className="font-semibold text-foreground">
          Seed profile
          <select className={field} value={EVENT_SEED_PROFILE} onChange={(e) => switchProfile(e.target.value as EventSeedProfile)}>
            <option value="demo">Demo (PRD scenarios)</option>
            <option value="staging">Staging numbers</option>
          </select>
        </label>
        <label className="font-semibold text-foreground">
          Connection state
          <select className={field} value={connection} onChange={(e) => setEventConnection(e.target.value as EventConnectionState)}>
            {EVENTS_CFG.connectionStates.map((state) => (
              <option key={state} value={state}>
                {state}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="text-xs text-muted-foreground">Changing the profile reloads the page and resets the saved risk levels.</p>
      {EVENT_CHECK_SETS.map((set) => {
        const rows = results[set.id];
        const failed = rows?.filter((row) => !row.pass).length ?? 0;
        return (
          <div key={set.id} className="space-y-2">
            <Button size="sm" className="h-8 px-3 text-xs" onClick={async () => {
                const rows = await set.run();
                setResults((prev) => ({ ...prev, [set.id]: rows }));
              }}>
              {set.button}
            </Button>
            {rows && (
              <>
                <p role="status" aria-live="polite" className="text-xs">
                  {rows.length - failed} passed, {failed} failed.
                </p>
                <ol className="space-y-1.5">
                  {rows.map((row) => (
                    <li key={row.id} className="rounded-md border border-border p-2 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold">{row.id}</span>
                        <Badge variant="outline" className={cn(!row.pass && 'border-destructive/40 bg-destructive/10 text-destructive')}>
                          {row.pass ? 'Pass' : 'Fail'}
                        </Badge>
                      </div>
                      <p className="mt-1 text-foreground">{row.label}</p>
                      {!row.pass && <p className="text-muted-foreground">{row.detail}</p>}
                    </li>
                  ))}
                </ol>
              </>
            )}
          </div>
        );
      })}
    </section>
  );
}
