import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useSiteLabel } from '@/features/assets/hooks';
import { cablePath, rollerMapPath } from '@/features/assets/paths';
import { useAssetsSnapshot } from '@/features/assets/store';
import { formatEventDate } from '@/lib/dateTime';
import { THREAT_MESSAGES } from '../config';
import { ThreatEmptyState } from '../ThreatEmptyState';
import type { ThreatDefinition } from '../types';
import { ROW, TD, TH } from './table';

/**
 * Protections tab (TFV 357). Rollers sit under Animal and rodent and keep their link to the
 * cable. Other threats show an empty state until their protection methods are defined.
 */
export function ProtectionsTab({ threat, canManage }: { threat: ThreatDefinition; canManage: boolean }) {
  const navigate = useNavigate();
  const { protections, cableById } = useAssetsSnapshot();
  const site = useSiteLabel();
  const rollers = useMemo(() => protections.filter((item) => !item.deleted).sort((a, b) => a.code.localeCompare(b.code)), [protections]);

  if (!threat.protections.includes('Rollers')) return <ThreatEmptyState title="No protection methods" message={THREAT_MESSAGES.noProtections} />;

  const add = (
    <Tooltip>
      <TooltipTrigger
        render={
          <span className="inline-flex">
            <Button size="sm" disabled={!canManage} onClick={() => navigate('/assets/rollers/new')} className="h-8 gap-1.5 px-3 text-xs">
              <Plus className="size-3.5" />
              Add roller
            </Button>
          </span>
        }
      />
      {!canManage && <TooltipContent className="text-xs">You do not have permission to manage protections for this threat.</TooltipContent>}
    </Tooltip>
  );

  if (!rollers.length) return <ThreatEmptyState title="No rollers" message="No rollers are recorded on the cables yet." action={add} />;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">
          Rollers keep animals off the cables. {rollers.length} {rollers.length === 1 ? 'roller is' : 'rollers are'} installed.
        </p>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => navigate('/assets/rollers')} className="h-8 px-3 text-xs">
            Manage rollers
          </Button>
          {add}
        </div>
      </div>
      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse text-xs">
            <thead className="border-b border-border bg-muted">
              <tr>
                <th className={TH}>Roller</th>
                <th className={TH}>Cable</th>
                <th className={TH}>Span</th>
                <th className={`${TH} text-right`}>Length</th>
                <th className={TH}>Site</th>
                <th className={TH}>Installed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rollers.map((roller) => {
                const cable = cableById.get(roller.cableId);
                return (
                  <tr key={roller.id} className={ROW} onClick={() => navigate(rollerMapPath(roller.id))}>
                    <td className={`${TD} font-mono font-semibold text-foreground`}>{roller.code}</td>
                    <td className={TD}>
                      {cable ? (
                        <Link to={cablePath(cable.id)} onClick={(e) => e.stopPropagation()} className="font-mono font-semibold text-primary hover:underline">
                          {cable.code}
                        </Link>
                      ) : (
                        <span className="text-muted-foreground">Deleted cable</span>
                      )}
                    </td>
                    <td className={`${TD} text-foreground`}>{roller.spanLabel}</td>
                    <td className={`${TD} text-right font-mono tabular-nums text-foreground`}>{roller.lengthM} m</td>
                    <td className={`${TD} text-foreground`}>{site(roller.siteId)}</td>
                    <td className={`${TD} text-muted-foreground`}>{formatEventDate(roller.installedAt).split(',').slice(0, 2).join(',')}</td>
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
