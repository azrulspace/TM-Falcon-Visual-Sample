import { useMemo } from 'react';
import { ShieldAlert } from 'lucide-react';
import { useAppContext } from '@/contexts/AppContext';
import { useEvents } from '@/contexts/EventsContext';
import { effectiveRiskKey } from '@/data/eventSelectors';
import { usePreventive } from '@/features/preventive/store';
import { ThreatIcon } from '@/features/threats/ThreatIcon';
import { visibleThreats } from '@/features/threats/rules';
import { useFieldSiteId, useSession } from './hooks';
import { FieldCard } from './parts';
import { threatSiteSummary } from './rules';

/**
 * Read only summary of each threat on the site of the field team: events not acknowledged, high
 * risk events, and open roller requests. Counted from the same records the web pages read.
 */
export function SiteSummaryCard() {
  const { role } = useSession();
  const { selectedSite } = useAppContext();
  const siteId = useFieldSiteId();
  const { events } = useEvents();
  const { requests } = usePreventive();
  const rows = useMemo(() => {
    const flat = events.map((event) => ({ threatId: event.threatId, siteId: event.siteId, state: event.state, highRisk: effectiveRiskKey(event) === 'high' }));
    return visibleThreats(role).map((threat) => ({ threat, ...threatSiteSummary(flat, requests, threat.id, siteId) }));
  }, [events, requests, role, siteId]);
  if (!rows.length) return null;

  return (
    <FieldCard title="Site summary" icon={<ShieldAlert className="size-4 text-foreground" strokeWidth={1.5} />}>
      <p className="mb-3 text-xs text-muted-foreground">{selectedSite}. Read only, from the same data as Threats on the web.</p>
      <div className="-mx-4 -mb-4 overflow-x-auto border-t border-border">
        <table aria-label="Threat summary of the site" className="w-full border-collapse text-xs">
          <thead>
            <tr className="bg-muted">
              <th scope="col" className="px-4 py-2 text-left font-semibold text-muted-foreground">Threat</th>
              <th scope="col" className="px-2 py-2 text-right font-semibold text-muted-foreground">Not acknowledged</th>
              <th scope="col" className="px-2 py-2 text-right font-semibold text-muted-foreground">High risk</th>
              <th scope="col" className="px-4 py-2 text-right font-semibold text-muted-foreground">Open requests</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((row) => (
              <tr key={row.threat.id}>
                <th scope="row" className="px-4 py-2.5 text-left font-medium text-foreground">
                  <span className="flex items-center gap-1.5">
                    <ThreatIcon threatId={row.threat.id} className="size-3.5 shrink-0" />
                    {row.threat.name}
                  </span>
                </th>
                <td className="px-2 py-2.5 text-right font-mono tabular-nums text-foreground">{row.pending}</td>
                <td className="px-2 py-2.5 text-right font-mono font-semibold tabular-nums text-severity-high">{row.highRisk}</td>
                <td className="px-4 py-2.5 text-right font-mono tabular-nums text-foreground">{row.openRequests}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </FieldCard>
  );
}
