import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ClipboardList } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useSiteLabel } from '@/features/assets/hooks';
import { cablePath, rollerMapPath } from '@/features/assets/paths';
import { useAssetsSnapshot } from '@/features/assets/store';
import type { InstallationRequest } from '@/features/preventive/types';
import { formatEventDate } from '@/lib/dateTime';
import { cn, EMPTY_VALUE } from '@/lib/utils';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useUiMode } from '@/hooks/useUiMode';
import { THREAT_MESSAGES } from '../config';
import { threatPath } from '../rules';
import { ThreatEmptyState } from '../ThreatEmptyState';
import { ThreatPageBar } from '../ThreatPageBar';
import type { ThreatDefinition } from '../types';
import { ROW, ROW_STATIC, TD, TH } from './table';

interface Row {
  key: string;
  code: string;
  cableCode: string;
  cableId: string | null;
  span: string;
  lengthM: number | null;
  siteId: string;
  installedAt: string;
  requestId: string | null;
  mapHref: string | null;
  inRegister: boolean;
}

const dateOnly = (value: string) => formatEventDate(value).split(',').slice(0, 2).join(',');

/**
 * Installation records (Deterrent): the rollers on the cables, from the asset register, joined
 * with the installation request each one came from. Records inserted from a request that the
 * register does not hold yet are listed too. 3D design is deferred.
 */
export function InstallationRecordsTab({ threat, requests, description }: { threat: ThreatDefinition; requests: InstallationRequest[]; description: string }) {
  const navigate = useNavigate();
  const { isTablet } = useUiMode();
  const { protections, cableById, cables } = useAssetsSnapshot();
  const site = useSiteLabel();
  const rows = useMemo<Row[]>(() => {
    const byProtection = new Map(requests.filter((item) => item.record?.protectionId).map((item) => [item.record!.protectionId!, item.id]));
    const fromRegister: Row[] = protections
      .filter((item) => !item.deleted)
      .map((item) => {
        const cable = cableById.get(item.cableId);
        return { key: item.id, code: item.code, cableCode: cable?.code ?? 'Deleted cable', cableId: cable?.id ?? null, span: item.spanLabel, lengthM: item.lengthM, siteId: item.siteId, installedAt: item.installedAt, requestId: byProtection.get(item.id) ?? null, mapHref: rollerMapPath(item.id), inRegister: true };
      });
    const fromRequests: Row[] = requests
      .filter((item) => item.record && !item.record.protectionId)
      .map((item) => {
        const cable = cables.find((entry) => entry.code === item.cableCode);
        return { key: item.id, code: item.record!.rollerCode, cableCode: item.cableCode, cableId: cable?.id ?? null, span: cable?.spanLabel ?? EMPTY_VALUE, lengthM: item.record!.lengthM, siteId: item.siteId, installedAt: item.record!.installedAt, requestId: item.id, mapHref: null, inRegister: false };
      });
    return [...fromRegister, ...fromRequests].sort((a, b) => b.installedAt.localeCompare(a.installedAt));
  }, [protections, cableById, cables, requests]);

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
                <tr key={row.key} className={row.mapHref ? ROW : ROW_STATIC} onClick={() => row.mapHref && navigate(row.mapHref)}>
                  <td className={TD}>
                    {row.inRegister ? (
                      <span className="font-mono font-semibold text-foreground">{row.code}</span>
                    ) : (
                      <Tooltip>
                        <TooltipTrigger render={<span className="inline-flex h-6 items-center rounded-[6px] border border-status-warning-border bg-status-warning-tint px-2 font-medium text-status-warning">Not in register</span>} />
                        <TooltipContent className="max-w-64 text-xs">Recorded on the request. The asset register has no roller for it yet, so it has no code or map point.</TooltipContent>
                      </Tooltip>
                    )}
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
                  <td className={`${TD} text-foreground`}>{row.span}</td>
                  <td className={`${TD} text-right tabular-nums text-foreground`}>{row.lengthM === null ? EMPTY_VALUE : `${row.lengthM} m`}</td>
                  <td className={`${TD} text-foreground`}>{site(row.siteId)}</td>
                  <td className={`${TD} text-muted-foreground`}>{dateOnly(row.installedAt)}</td>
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
