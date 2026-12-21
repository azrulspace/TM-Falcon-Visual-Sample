import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Cylinder, Plus, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useRestore } from '@/features/assets/actions';
import { CategoryBadge } from '@/features/assets/CategoryBadge';
import { PROTECTION_CABLE_CODE } from '@/features/assets/config';
import { assetsApi, useAssetPermissions, useAssetsLoad, useAssetsSnapshot, useCategories, usePassiveProtections, useSiteLabel } from '@/features/assets/hooks';
import { ActiveDeletedSwitch, SearchField, SelectFilter } from '@/features/assets/ListControls';
import { rollerMapPath, rollerPath } from '@/features/assets/paths';
import { RecordTable, type RecordColumn } from '@/features/assets/RecordTable';
import { RegisterShell } from '@/features/assets/RegisterShell';
import { countLabel, formatCalendarDate, formatLength, pageOf } from '@/features/assets/rules';
import type { PassiveProtection } from '@/features/assets/types';
import { useListQuery } from '@/features/assets/useListQuery';
import { UnknownSiteNotice } from '@/features/sites/SiteNotices';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';

const NO_CATEGORIES: string[] = [];
const link = 'rounded text-link hover:text-link-hover hover:underline focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary';

/** The Passive Protection tab (file A2, section 1): protection installed on distribution spans. */
export default function ProtectionRegister() {
  const { query, unknownSite, update, clear, sites } = useListQuery(NO_CATEGORIES);
  const matches = usePassiveProtections(query);
  const { cableById } = useAssetsSnapshot();
  const { getCategory } = useCategories();
  const load = useAssetsLoad();
  const { canEdit } = useAssetPermissions();
  const site = useSiteLabel();
  const navigate = useNavigate();
  const restore = useRestore();
  const { isTablet } = useUiMode();
  const { rows, page } = pageOf(matches, query.page, query.pageSize);
  const deleted = query.status === 'deleted';
  const button = isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs';
  const filtered = Boolean(query.search || query.siteId);

  const columns = useMemo<RecordColumn<PassiveProtection>[]>(() => {
    const list: RecordColumn<PassiveProtection>[] = [
      {
        key: 'code',
        label: 'Code',
        render: (item) => (
          <Link to={rollerMapPath(item.id)} onClick={(event) => event.stopPropagation()} className={cn(link, 'font-mono font-semibold')} aria-label={`Show ${item.code} on the map`}>
            {item.code}
          </Link>
        ),
      },
      { key: 'type', label: 'Type', render: (item) => getCategory(item.typeCode)?.name ?? item.typeCode },
      { key: 'site', label: 'Site', render: (item) => site(item.siteId) },
      {
        key: 'span',
        label: 'Installed On',
        render: (item) => (
          <span className="inline-flex items-center gap-1.5">
            <CategoryBadge code={cableById.get(item.cableId)?.categoryCode ?? PROTECTION_CABLE_CODE} />
            <span className="font-mono">{item.spanLabel}</span>
          </span>
        ),
      },
      { key: 'length', label: 'Length', render: (item) => <span className="tabular-nums">{formatLength(item.lengthM)}</span> },
      { key: 'installed', label: 'Installation date', render: (item) => formatCalendarDate(item.installedAt) },
    ];
    if (canEdit)
      list.push({
        key: 'actions',
        label: 'Actions',
        controls: true,
        className: 'w-24 text-right',
        render: (item) =>
          item.deleted ? (
            <Button variant="outline" size="sm" className={cn('gap-1.5', isTablet ? 'h-11 px-4 text-sm' : 'h-7 px-2.5 text-xs')} onClick={() => void restore(item.code, () => assetsApi.restoreProtection(item.id))}>
              <RotateCcw className="size-3.5" />
              Restore
            </Button>
          ) : (
            <Link to={`${rollerPath(item.id)}/edit`} aria-label={`Edit ${item.code}`} className={cn(link, 'inline-flex items-center font-medium', isTablet && 'min-h-[44px] px-2 text-sm')}>
              Edit
            </Link>
          ),
      });
    return list;
  }, [getCategory, site, cableById, canEdit, isTablet, restore]);

  return (
    <RegisterShell
      tab="rollers"
      intro="Passive protection, such as rollers, on Distribution Cable (FDCBL) spans. A code opens it on the map."
      action={
        canEdit && (
          <Button size="sm" className={cn('gap-1.5 font-semibold', button)} onClick={() => navigate('/assets/rollers/new')}>
            <Plus className="size-3.5" />
            Add protection
          </Button>
        )
      }
    >
      <div className="space-y-3">
        <UnknownSiteNotice show={unknownSite} />
        <ActiveDeletedSwitch value={query.status} onChange={(status) => update({ status })} />
        <div className="flex flex-wrap items-center gap-2">
          <SearchField label="Search code or cable code" value={query.search} onChange={(search) => update({ search })} />
          <SelectFilter label="Site" value={query.siteId} onChange={(siteId) => update({ siteId })} options={[{ value: '', label: 'All sites' }, ...sites.map((entry) => ({ value: entry.id, label: entry.name }))]} />
        </div>
        <RecordTable
          label={deleted ? 'Deleted passive protection' : 'Passive protection'}
          rows={rows}
          columns={columns}
          load={load}
          empty={{
            icon: <Cylinder className="size-5" />,
            title: filtered ? 'No protection matches your filters.' : deleted ? 'No deleted protection.' : 'No protection yet.',
            action: filtered ? (
              <Button variant="outline" size="sm" className={button} onClick={clear}>
                Clear filters
              </Button>
            ) : undefined,
          }}
          summary={countLabel(matches.length, 'record')}
          page={page}
          pageSize={query.pageSize}
          total={matches.length}
          noun={['record', 'records']}
          onPage={(next) => update({ page: next })}
          onPageSize={(pageSize) => update({ pageSize })}
        />
      </div>
    </RegisterShell>
  );
}
