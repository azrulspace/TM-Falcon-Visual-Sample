import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ClipboardList } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useSiteLabel } from '@/features/assets/hooks';
import { cablePath, rollerMapPath } from '@/features/assets/paths';
import { useAssetsSnapshot } from '@/features/assets/store';
import type { InstallationRequest } from '@/features/preventive/types';
import { RollerCode } from '@/features/deterrent/badges';
import { rollerRows } from '@/features/deterrent/rules';
import { cn, EMPTY_VALUE } from '@/lib/utils';
import { useUiMode } from '@/hooks/useUiMode';
import { calendarDate } from '../calendarDate';
import { THREAT_MESSAGES } from '../config';
import { threatPath } from '../rules';
import { ThreatEmptyState } from '../ThreatEmptyState';
import { ThreatPageBar } from '../ThreatPageBar';
import type { ThreatDefinition } from '../types';
import { ROW, ROW_STATIC, TD, TH } from './table';

/**
 * Installation records (Deterrent): the rollers on the cables, from the asset register, joined
 * with the installation request each one came from. Records inserted from a request that the
 * register does not hold yet are listed too. 3D design is deferred.
 */
export function InstallationRecordsTab({ threat, requests, description }: { threat: ThreatDefinition; requests: InstallationRequest[]; description: string }) {
  const navigate = useNavigate();
  const { isTablet } = useUiMode();
  const { protections, cables } = useAssetsSnapshot();
  const site = useSiteLabel();
  const rows = useMemo(() => rollerRows(protections, cables, requests), [protections, cables, requests]);

  const requestsButton = (
    <Button size="sm" variant="outline" onClick={() => navigate(threatPath(threat.id, 'preventive', 'requests'))} className={cn('gap-1.5', isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs')}>
      <ClipboardList className={isTablet ? 'size-4' : 'size-3.5'} />
      Installation requests
    </Button>
  );
  if (!rows.length) return <ThreatEmptyState title="No installation records" message={THREAT_MESSAGES.noInstallations} action={requestsButton} />;

  return (
    <div className="flex flex-col gap-4">
      <ThreatPageBar description={description} meta={`${rows.length} ${rows.length === 1 ? 'installation' : 'installations'}. New records come from installation requests.`} actions={requestsButton} />
      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] border-collapse text-xs">
            <thead className="border-b border-border bg-muted">
              <tr>
                <th className={TH}>Roller</th>
                <th className={TH}>Cable</th>
                <th className={TH}>Span</th>
                <th className={`${TH} text-right`}>Length</th>
                <th className={TH}>Site</th>
                <th className={TH}>Installed</th>
                <th className={TH}>Request</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((row) => (
                <tr key={row.key} className={row.protectionId ? ROW : ROW_STATIC} onClick={() => row.protectionId && navigate(rollerMapPath(row.protectionId))}>
                  <td className={TD}>
                    <RollerCode code={row.code} />
                  </td>
                  <td className={TD}>
                    {row.cableId ? (
                      <Link to={cablePath(row.cableId)} onClick={(e) => e.stopPropagation()} className="font-mono font-semibold text-link hover:underline">
                        {row.cableCode}
                      </Link>
                    ) : (
                      <span className="font-mono text-muted-foreground">{row.cableCode}</span>
                    )}
                  </td>
                  <td className={`${TD} text-foreground`}>{row.span ?? EMPTY_VALUE}</td>
                  <td className={`${TD} text-right tabular-nums text-foreground`}>{row.lengthM === null ? EMPTY_VALUE : `${row.lengthM} m`}</td>
                  <td className={`${TD} text-foreground`}>{site(row.siteId)}</td>
                  <td className={`${TD} text-muted-foreground`}>{calendarDate(row.installedAt)}</td>
                  <td className={TD}>
                    {row.requestId ? (
                      <Link to={`${threatPath(threat.id, 'preventive', 'requests')}?request=${row.requestId}`} onClick={(e) => e.stopPropagation()} className="font-mono font-semibold text-link hover:underline">
                        {row.requestId}
                      </Link>
                    ) : (
                      <span className="text-muted-foreground">{EMPTY_VALUE}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
