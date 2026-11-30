import { Link } from 'react-router-dom';
import { MapPin, Pencil, Plus, Trash2 } from 'lucide-react';
import { PlainHeader, SortHeader, TableEmpty, TableError, TableLoading } from '@/components/common/TableParts';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';
import { SITE_MESSAGES } from './config';
import { formatCount, formatSiteCoordinates, type SiteSortKey } from './rules';
import type { Site, SiteStats } from './types';

const COUNT_LINKS: Record<keyof SiteStats, { path: string; label: string }> = {
  devices: { path: '/assets/inventory', label: 'devices' },
  assets: { path: '/assets/poles', label: 'assets' },
  cables: { path: '/assets/cable-spans', label: 'cables' },
};

/** A count that opens the matching list filtered by the site. Zero is plain text. */
function CountCell({ site, stat }: { site: Site; stat: keyof SiteStats }) {
  const value = site.baselineStats[stat];
  if (!value) return <span className="font-mono tabular-nums text-muted-foreground">0</span>;
  const target = COUNT_LINKS[stat];
  return (
    <Link
      to={`${target.path}?siteId=${encodeURIComponent(site.id)}`}
      aria-label={`${formatCount(value)} ${target.label} on ${site.name}. Open the filtered list.`}
      className="rounded font-mono tabular-nums text-link hover:text-link-hover hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary"
    >
      {formatCount(value)}
    </Link>
  );
}

/** Edit or delete icon button. The system site keeps both disabled with the reason. */
function RowAction({ label, disabled, onClick, id, children }: { label: string; disabled: boolean; onClick: () => void; id: string; children: React.ReactNode }) {
  const { isTablet } = useUiMode();
  return (
    <Tooltip>
      <TooltipTrigger render={<span className="inline-flex" tabIndex={disabled ? 0 : -1} />}>
        <Button id={id} variant="ghost" size="icon-sm" aria-label={label} disabled={disabled} onClick={onClick} className={isTablet ? 'size-11' : 'size-8'}>
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent className="text-xs">{disabled ? SITE_MESSAGES.systemSite : label.split(' ').slice(0, 2).join(' ')}</TooltipContent>
    </Tooltip>
  );
}

export interface SitesTableProps {
  sites: Site[];
  sortKey: SiteSortKey;
  direction: 'asc' | 'desc';
  onSort: (key: SiteSortKey) => void;
  highlightId?: string;
  canEdit: boolean;
  loadState: { status: 'loading' | 'ready' | 'error'; message?: string; retry: () => void };
  onEdit: (site: Site) => void;
  onDelete: (site: Site) => void;
  onCreate: () => void;
}

/** The Sites register table (section 5.1). */
export function SitesTable({ sites, sortKey, direction, onSort, highlightId, canEdit, loadState, onEdit, onDelete, onCreate }: SitesTableProps) {
  const onlySystem = sites.every((site) => site.isSystem);
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
      {loadState.status === 'loading' ? (
        <TableLoading label="Loading sites" rows={3} />
      ) : loadState.status === 'error' ? (
        <TableError message={loadState.message ?? 'Unable to load sites. Try again.'} onRetry={loadState.retry} />
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead className="border-b border-border bg-muted">
                <tr>
                  <SortHeader label="Site" field="name" sortKey={sortKey} direction={direction} onSort={onSort} className="pl-4" />
                  <SortHeader label="Devices" field="devices" sortKey={sortKey} direction={direction} onSort={onSort} className="text-right" />
                  <SortHeader label="Assets" field="assets" sortKey={sortKey} direction={direction} onSort={onSort} className="text-right" />
                  <SortHeader label="Cables" field="cables" sortKey={sortKey} direction={direction} onSort={onSort} className="text-right" />
                  <PlainHeader className="text-right">Grouping distance (m)</PlainHeader>
                  <PlainHeader className="w-24 pr-4 text-right">
                    <span className="sr-only">Actions</span>
                  </PlainHeader>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {sites.map((site) => (
                  <tr key={site.id} data-site-row={site.id} className={cn('h-14 transition-colors', highlightId === site.id ? 'bg-primary/15' : 'hover:bg-muted')}>
                    <td className="py-2 pl-4 pr-2">
                      <div className="flex items-center gap-2">
                        {site.isSystem ? (
                          <span className="text-sm font-semibold text-foreground">{site.name}</span>
                        ) : (
                          <Link
                            to={`/settings/sites/${encodeURIComponent(site.id)}/edit`}
                            className="rounded text-sm font-semibold text-link hover:text-link-hover hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary"
                          >
                            {site.name}
                          </Link>
                        )}
                        {site.isSystem && (
                          <Badge variant="outline" className="rounded-full text-muted-foreground">
                            System
                          </Badge>
                        )}
                      </div>
                      <div className="font-mono text-xs text-muted-foreground">{formatSiteCoordinates(site)}</div>
                    </td>
                    <td className="px-2 py-2 text-right">
                      <CountCell site={site} stat="devices" />
                    </td>
                    <td className="px-2 py-2 text-right">
                      <CountCell site={site} stat="assets" />
                    </td>
                    <td className="px-2 py-2 text-right">
                      <CountCell site={site} stat="cables" />
                    </td>
                    <td className="px-2 py-2 text-right font-mono tabular-nums text-foreground">{formatCount(site.groupingDistanceM)}</td>
                    <td className="py-2 pl-2 pr-4">
                      {canEdit && (
                        <div className="flex justify-end gap-1">
                          <RowAction id={`site-edit-${site.id}`} label={`Edit site ${site.name}`} disabled={site.isSystem} onClick={() => onEdit(site)}>
                            <Pencil className="size-4" />
                          </RowAction>
                          <RowAction id={`site-delete-${site.id}`} label={`Delete site ${site.name}`} disabled={site.isSystem} onClick={() => onDelete(site)}>
                            <Trash2 className="size-4" />
                          </RowAction>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {onlySystem && (
            <div className="border-t border-border">
              <TableEmpty
                icon={<MapPin className="size-5" />}
                title="No sites yet. Create the first site."
                action={
                  canEdit && (
                    <Button size="sm" className="h-8 gap-1.5 px-3 text-xs" onClick={onCreate}>
                      <Plus className="size-3.5" />
                      New site
                    </Button>
                  )
                }
              />
            </div>
          )}
        </>
      )}
    </div>
  );
}
