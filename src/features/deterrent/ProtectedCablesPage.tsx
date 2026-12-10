import { Link, useNavigate } from 'react-router-dom';
import { Map as MapIcon, MapPin } from 'lucide-react';
import { useSiteLabel } from '@/features/assets/hooks';
import { cablePath, rollerMapPath } from '@/features/assets/paths';
import { ActionButton } from '@/features/threats/ActionButton';
import { isOpenRequest } from '@/features/preventive/rules';
import type { InstallationRequest } from '@/features/preventive/types';
import { calendarDate } from '@/features/threats/calendarDate';
import { THREAT_MESSAGES } from '@/features/threats/config';
import { threatPath } from '@/features/threats/rules';
import { ROW, TD, TH } from '@/features/threats/tabs/table';
import { ThreatEmptyState } from '@/features/threats/ThreatEmptyState';
import { ThreatPageBar } from '@/features/threats/ThreatPageBar';
import type { ThreatDefinition } from '@/features/threats/types';
import { EMPTY_VALUE } from '@/lib/utils';
import { ConditionBadge } from './badges';
import { protectedCables } from './rules';
import { useDeterrent, useRollers } from './store';

/**
 * Protected cable associations: one line per cable span that carries rollers in the asset
 * register, the same rollers the Passive protection layer of Asset Maps draws. A row opens the
 * span on Asset Maps. Installations recorded only on a request are not on the map, so they are
 * counted in the bar instead of listed.
 */
export function ProtectedCablesPage({ threat, requests, description }: { threat: ThreatDefinition; requests: InstallationRequest[]; description: string }) {
  const navigate = useNavigate();
  const rollers = useRollers();
  const { inspections } = useDeterrent();
  const site = useSiteLabel();
  const mapped = rollers.filter((row) => row.protectionId);
  const offMap = rollers.length - mapped.length;
  const rows = protectedCables(mapped, inspections);
  const open = requests.filter(isOpenRequest);
  const waiting = open.filter((item) => !rows.some((row) => row.cableCode === item.cableCode));

  if (!rows.length) return <ThreatEmptyState title="No protected cables" message={THREAT_MESSAGES.noRollers} />;

  return (
    <div className="flex flex-col gap-4">
      <ThreatPageBar
        description={description}
        meta={
          <>
            {rows.length} protected {rows.length === 1 ? 'span' : 'spans'} on Asset Maps.{' '}
            {offMap > 0 && `${offMap} ${offMap === 1 ? 'installation is' : 'installations are'} recorded only on a request and not on the map yet. `}
            {waiting.length > 0 && (
              <Link to={threatPath(threat.id, 'preventive', 'requests')} className="font-medium text-link hover:underline">
                {waiting.length} more {waiting.length === 1 ? 'span has' : 'spans have'} an open request.
              </Link>
            )}
          </>
        }
        actions={<ActionButton variant="outline" icon={MapIcon} label="Open Asset Maps" onClick={() => navigate('/assets/maps?layer=rollers')} />}
      />
      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] border-collapse text-xs">
            <thead className="border-b border-border bg-muted">
              <tr>
                <th className={TH}>Cable</th>
                <th className={TH}>Site</th>
                <th className={`${TH} text-right`}>Roller records</th>
                <th className={`${TH} text-right`}>Protected length</th>
                <th className={TH}>Condition</th>
                <th className={TH}>Last installed</th>
                <th className={TH}>Open request</th>
                <th className={TH}>
                  <span className="sr-only">Map</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((row) => {
                const request = open.find((item) => item.cableCode === row.cableCode);
                return (
                  <tr key={row.cableCode} className={ROW} onClick={() => navigate(rollerMapPath(row.protectionIds[0]))}>
                    <td className={TD}>
                      {row.cableId ? (
                        <Link to={cablePath(row.cableId)} onClick={(e) => e.stopPropagation()} className="font-mono font-semibold text-link hover:underline">
                          {row.cableCode}
                        </Link>
                      ) : (
                        <span className="font-mono text-muted-foreground">{row.cableCode}</span>
                      )}
                    </td>
                    <td className={`${TD} text-foreground`}>{site(row.siteId)}</td>
                    <td className={`${TD} text-right tabular-nums text-foreground`}>{row.rollers}</td>
                    <td className={`${TD} text-right tabular-nums text-foreground`}>{row.lengthM} m</td>
                    <td className={TD}>
                      <ConditionBadge condition={row.condition} />
                    </td>
                    <td className={`${TD} text-muted-foreground`}>{calendarDate(row.lastInstalled)}</td>
                    <td className={TD}>
                      {request ? (
                        <Link to={`${threatPath(threat.id, 'preventive', 'requests')}?request=${request.id}`} onClick={(e) => e.stopPropagation()} className="font-mono font-semibold text-link hover:underline">
                          {request.id}
                        </Link>
                      ) : (
                        <span className="text-muted-foreground">{EMPTY_VALUE}</span>
                      )}
                    </td>
                    <td className={`${TD} text-right`}>
                      <Link to={rollerMapPath(row.protectionIds[0])} onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1 font-medium text-link hover:underline">
                        <MapPin className="size-3.5 shrink-0" strokeWidth={1.5} />
                        Show on map
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
