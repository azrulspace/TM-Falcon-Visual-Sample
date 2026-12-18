import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Pencil, RotateCcw, SearchX, Trash2, type LucideIcon } from 'lucide-react';
import { BentoCard } from '@/components/common/Bento';
import { PrototypeNotice } from '@/components/common/PrototypeNotice';
import { TableEmpty, TableError } from '@/components/common/TableParts';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';
import { useRestore } from './actions';
import { CategoryBadge } from './CategoryBadge';
import { DeleteRecordDialog, type DeleteTarget } from './DeleteRecordDialog';
import { useAssetPermissions, useAssetsLoad } from './hooks';
import { segmentClass } from './ListControls';
import { RecordTimeline } from './RecordTimeline';
import { Breadcrumbs } from './RegisterShell';
import { assetsPreview } from './store';
import type { Asset, Cable } from './types';

/**
 * Frame of an asset or cable detail: breadcrumb, code, category, Edit and Delete, the deleted
 * banner and the Details and Timeline segments. Also covers loading, error and unknown ids.
 */
export function RecordPage<T extends Asset | Cable>({
  record,
  parent,
  notFound,
  onEdit,
  deleteTarget,
  restore,
  children,
}: {
  record: T | undefined;
  parent: { label: string; to: string };
  notFound: string;
  onEdit: (record: T) => void;
  deleteTarget: (record: T) => DeleteTarget;
  restore: (record: T) => Promise<unknown>;
  /** The Details segment. */
  children: (record: T) => ReactNode;
}) {
  const load = useAssetsLoad();
  const { canEdit } = useAssetPermissions();
  const { isTablet } = useUiMode();
  const navigate = useNavigate();
  const runRestore = useRestore();
  const [params, setParams] = useSearchParams();
  const [deleting, setDeleting] = useState<DeleteTarget | null>(null);
  const tab = params.get('tab') === 'timeline' ? 'timeline' : 'details';
  const button = cn('gap-1.5', isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs');

  useEffect(() => {
    document.title = `${record?.code ?? notFound} | Falcon`;
  }, [record?.code, notFound]);

  if (load.status === 'loading') {
    return (
      <div role="status" aria-label="Loading record" className="mx-auto w-full max-w-[1600px] space-y-3">
        <Skeleton className="h-4 w-48" />
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }
  if (load.status === 'error') return <TableError message={load.message ?? 'Unable to load assets. Try again.'} onRetry={load.retry} />;
  if (!record) {
    return (
      <div className="mx-auto w-full max-w-[1600px]">
        <h1 className="sr-only">{notFound}</h1>
        <TableEmpty
          icon={<SearchX className="size-5" />}
          title={notFound}
          action={
            <Button variant="outline" size="sm" className={button} onClick={() => navigate(parent.to)}>
              Back to {parent.label}
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1600px] pb-16">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-2">
          <Breadcrumbs root={false} items={[{ label: parent.label, to: parent.to }, { label: record.code }]} />
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="break-all text-2xl font-semibold tracking-tight text-foreground">{record.code}</h1>
            <PrototypeNotice available={assetsPreview} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <CategoryBadge code={record.categoryCode} />
          </div>
        </div>
        {canEdit && !record.deleted && (
          <div className="flex shrink-0 items-center gap-2">
            <Button variant="outline" size="sm" className={button} onClick={() => onEdit(record)}>
              <Pencil className="size-3.5" />
              Edit
            </Button>
            <Button variant="destructive" size="sm" className={button} onClick={() => setDeleting(deleteTarget(record))}>
              <Trash2 className="size-3.5" />
              Delete
            </Button>
          </div>
        )}
      </div>

      {record.deleted && (
        <div role="status" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-status-warning-border bg-status-warning-tint px-3 py-2 text-xs text-status-warning">
          <span className="font-semibold">This {parent.label === 'Cables' ? 'cable' : 'asset'} is deleted.</span>
          {canEdit && (
            <Button variant="outline" size="sm" className={button} onClick={() => void runRestore(record.code, () => restore(record))}>
              <RotateCcw className="size-3.5" />
              Restore
            </Button>
          )}
        </div>
      )}

      <Tabs
        value={tab}
        onValueChange={(next) => {
          const updated = new URLSearchParams(params);
          if (next === 'timeline') updated.set('tab', 'timeline');
          else updated.delete('tab');
          setParams(updated, { replace: true });
        }}
        className="gap-4"
      >
        <TabsList aria-label="Record view" className={cn(isTablet && 'h-11')}>
          <TabsTrigger value="details" className={cn(segmentClass, isTablet && 'px-4 text-sm')}>
            Details
          </TabsTrigger>
          <TabsTrigger value="timeline" className={cn(segmentClass, isTablet && 'px-4 text-sm')}>
            Timeline
          </TabsTrigger>
        </TabsList>
        <TabsContent value="details">{children(record)}</TabsContent>
        <TabsContent value="timeline">
          <RecordTimeline entityId={record.id} />
        </TabsContent>
      </Tabs>
      <DeleteRecordDialog target={deleting} onClose={() => setDeleting(null)} />
    </div>
  );
}

/** A titled card with labelled values. */
export function DetailCard({
  title,
  items,
  columns = 3,
  lead,
  icon,
  bento = false,
}: {
  title: string;
  items: Array<{ label: string; value: ReactNode; /** Takes the whole row. */ wide?: boolean }>;
  columns?: 2 | 3;
  /** Shown above the values, for example the event a record comes from. */
  lead?: ReactNode;
  icon?: LucideIcon;
  /** The bento frame of the threat pages: a shell with the title and a raised panel. Off by default. */
  bento?: boolean;
}) {
  const values = items.length > 0 && (
    <dl className={cn('grid grid-cols-1 gap-4 text-xs sm:grid-cols-2', columns === 3 && 'lg:grid-cols-3', !bento && 'p-4')}>
      {items.map((item) => (
        <div key={item.label} className={cn('min-w-0', item.wide && 'sm:col-span-full')}>
          <dt className="mb-0.5 text-muted-foreground">{item.label}</dt>
          <dd className="break-words text-foreground">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
  if (bento)
    return (
      <BentoCard title={title} icon={icon}>
        {lead && <div className="flex flex-col gap-3 text-xs text-muted-foreground">{lead}</div>}
        {values}
      </BentoCard>
    );
  return (
    <section aria-label={title} className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
      <h2 className="border-b border-border px-4 py-3 text-sm font-semibold text-foreground">{title}</h2>
      {lead && <div className={cn('flex flex-col gap-3 px-4 pt-4 text-xs text-muted-foreground', !items.length && 'pb-4')}>{lead}</div>}
      {values}
    </section>
  );
}

export function NotSet() {
  return <span className="text-muted-foreground">Not set</span>;
}
