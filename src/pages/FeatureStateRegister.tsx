import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Layers, Pencil, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { ASSET_CFG, ASSET_MESSAGES, NEPS_STATE_CODES } from '@/features/assets/config';
import { DeleteFeatureStateDialog, FeatureStateDialog } from '@/features/assets/FeatureStateDialogs';
import { useAssetPermissions, useAssetsLoad, useFeatureStates, useRecordCounts } from '@/features/assets/hooks';
import { SearchField } from '@/features/assets/ListControls';
import { RecordTable, type RecordColumn } from '@/features/assets/RecordTable';
import { RegisterShell } from '@/features/assets/RegisterShell';
import { countLabel, formatNumber, pageOf } from '@/features/assets/rules';
import type { FeatureState } from '@/features/assets/types';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';

type Row = FeatureState & { id: string };

/** A count that opens the matching list. Zero is plain text. */
function CountLink({ value, to, label }: { value: number; to: string; label: string }) {
  if (!value) return <span className="font-mono tabular-nums text-muted-foreground">0</span>;
  return (
    <Link to={to} aria-label={label} onClick={(event) => event.stopPropagation()} className="rounded font-mono tabular-nums text-link hover:text-link-hover hover:underline focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary">
      {formatNumber(value)}
    </Link>
  );
}

/** The Feature states tab (file A2, section 3). */
export default function FeatureStateRegister() {
  const { featureStates } = useFeatureStates();
  const counts = useRecordCounts();
  const load = useAssetsLoad();
  const { canAdmin } = useAssetPermissions();
  const { isTablet } = useUiMode();
  const [params, setParams] = useSearchParams();
  const [editing, setEditing] = useState<{ target: FeatureState | null } | null>(null);
  const [deleting, setDeleting] = useState<FeatureState | null>(null);
  const [pageSize, setPageSize] = useState<number>(ASSET_CFG.pageSize);
  const [pageNumber, setPageNumber] = useState(1);
  const search = params.get('q') ?? '';
  const needle = search.trim().toLowerCase();
  const matches = featureStates
    .filter((state) => !needle || state.code.toLowerCase().includes(needle) || state.name.toLowerCase().includes(needle))
    .map((state) => ({ ...state, id: state.code }));
  const { rows, page } = pageOf(matches, pageNumber, pageSize);
  const icon = isTablet ? 'size-11' : 'size-8';

  const columns = useMemo<RecordColumn<Row>[]>(() => {
    const list: RecordColumn<Row>[] = [
      { key: 'code', label: 'Code', render: (state) => <span className="font-mono">{state.code}</span> },
      { key: 'name', label: 'Name', render: (state) => state.name },
      { key: 'order', label: 'Order', render: (state) => <span className="font-mono tabular-nums">{state.order}</span> },
      {
        key: 'assets',
        label: 'Assets',
        render: (state) => <CountLink value={counts.assetsByState[state.code] ?? 0} to={`/assets?featureState=${encodeURIComponent(state.code)}`} label={`${formatNumber(counts.assetsByState[state.code] ?? 0)} assets with ${state.name}. Open the filtered list.`} />,
      },
      {
        key: 'cables',
        label: 'Cables',
        render: (state) => <CountLink value={counts.cablesByState[state.code] ?? 0} to={`/cables?featureState=${encodeURIComponent(state.code)}`} label={`${formatNumber(counts.cablesByState[state.code] ?? 0)} cables with ${state.name}. Open the filtered list.`} />,
      },
    ];
    if (canAdmin)
      list.push({
        key: 'actions',
        label: 'Actions',
        controls: true,
        className: 'w-28 text-right',
        render: (state) => {
          const protectedState = NEPS_STATE_CODES.includes(state.code);
          const remove = (
            <Button variant="ghost" size="icon-sm" className={icon} aria-label={`Delete ${state.name}`} disabled={protectedState} onClick={() => setDeleting(state)}>
              <Trash2 className="size-3.5" />
            </Button>
          );
          return (
            <span className="inline-flex items-center gap-1">
              <Button variant="ghost" size="icon-sm" className={icon} aria-label={`Edit ${state.name}`} onClick={() => setEditing({ target: state })}>
                <Pencil className="size-3.5" />
              </Button>
              {protectedState ? (
                <Tooltip>
                  <TooltipTrigger render={<span className="inline-flex" tabIndex={0} />}>{remove}</TooltipTrigger>
                  <TooltipContent className="text-xs">{ASSET_MESSAGES.nepsState}</TooltipContent>
                </Tooltip>
              ) : (
                remove
              )}
            </span>
          );
        },
      });
    return list;
  }, [counts, canAdmin, icon]);

  return (
    <RegisterShell
      tab="feature_states"
      intro="The life stage of each asset and cable, in the order every dropdown shows them. The code cannot change after it is saved. The NEPS data load uses ASB, UC, MOD, PAD and PPF."
      writes={canAdmin}
    >
      <div className="space-y-3">
        {canAdmin && (
          <Button size="sm" className={cn('gap-1.5 font-semibold', isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs')} onClick={() => setEditing({ target: null })}>
            <Plus className="size-3.5" />
            Add
          </Button>
        )}
        <div>
          <SearchField
            label="Search code or name"
            value={search}
            onChange={(value) => {
              setPageNumber(1);
              setParams(value ? { q: value } : {}, { replace: true });
            }}
          />
        </div>
        <RecordTable
          label="Feature states"
          rows={rows}
          columns={columns}
          load={load}
          empty={{ icon: <Layers className="size-5" />, title: needle ? 'No feature states match your search.' : 'No feature states yet.' }}
          summary={countLabel(matches.length, 'record')}
          page={page}
          pageSize={pageSize}
          total={matches.length}
          noun={['record', 'records']}
          onPage={setPageNumber}
          onPageSize={(size) => {
            setPageSize(size);
            setPageNumber(1);
          }}
        />
      </div>
      <FeatureStateDialog open={editing !== null} target={editing?.target ?? null} onClose={() => setEditing(null)} />
      <DeleteFeatureStateDialog target={deleting} onClose={() => setDeleting(null)} />
    </RegisterShell>
  );
}
