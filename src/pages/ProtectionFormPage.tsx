import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { RotateCcw, SearchX, Trash2 } from 'lucide-react';
import { AccessDenied } from '@/components/common/AccessDenied';
import { PrototypeNotice } from '@/components/common/PrototypeNotice';
import { TableEmpty, TableError } from '@/components/common/TableParts';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/contexts/ToastContext';
import { useRestore } from '@/features/assets/actions';
import { ASSET_MESSAGES } from '@/features/assets/config';
import { DeleteRecordDialog, type DeleteTarget } from '@/features/assets/DeleteRecordDialog';
import { assetsApi, useAssetPermissions, useAssetsLoad, useProtection } from '@/features/assets/hooks';
import { ProtectionForm } from '@/features/assets/ProtectionForm';
import { Breadcrumbs } from '@/features/assets/RegisterShell';
import { assetsPreview } from '@/features/assets/store';

const LIST = '/assets/rollers';

/** Add and edit passive protection (file A2, section 1 item 5). */
export default function ProtectionFormPage() {
  const { id } = useParams();
  const record = useProtection(id);
  const { canEdit } = useAssetPermissions();
  const load = useAssetsLoad();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const restore = useRestore();
  const [deleting, setDeleting] = useState<DeleteTarget | null>(null);
  const title = id ? `Edit ${record?.code ?? 'protection'}` : 'Add protection';

  useEffect(() => {
    document.title = `${title} | Falcon`;
  }, [title]);

  if (!canEdit) return <AccessDenied pageTitle={title} />;
  if (load.status === 'loading') return <Skeleton aria-label="Loading form" className="mx-auto h-96 w-full max-w-3xl" />;
  if (load.status === 'error') return <TableError message={load.message ?? ASSET_MESSAGES.loadFailure} onRetry={load.retry} />;
  if (id && !record)
    return (
      <TableEmpty
        icon={<SearchX className="size-5" />}
        title={ASSET_MESSAGES.protectionNotFound}
        action={
          <Button variant="outline" size="sm" className="h-8 px-3 text-xs" onClick={() => navigate(LIST)}>
            Back to Passive Protection
          </Button>
        }
      />
    );

  return (
    <div className="mx-auto w-full max-w-3xl pb-16">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-2">
          <Breadcrumbs items={[{ label: 'Passive Protection', to: LIST }, ...(record ? [{ label: record.code }, { label: 'Edit' }] : [{ label: 'Add protection' }])]} />
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">{title}</h1>
            <PrototypeNotice available={assetsPreview} />
          </div>
        </div>
        {record && !record.deleted && (
          <Button
            variant="destructive"
            size="sm"
            className="h-8 gap-1.5 px-3 text-xs"
            onClick={() => setDeleting({ code: record.code, remove: () => assetsApi.deleteProtection(record.id) })}
          >
            <Trash2 className="size-3.5" />
            Delete
          </Button>
        )}
      </div>
      {record?.deleted ? (
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-status-warning-border bg-status-warning-tint px-3 py-2 text-xs text-status-warning">
          <span className="font-semibold">This protection is deleted.</span>
          <Button variant="outline" size="sm" className="h-8 gap-1.5 px-3 text-xs" onClick={() => void restore(record.code, () => assetsApi.restoreProtection(record.id))}>
            <RotateCcw className="size-3.5" />
            Restore
          </Button>
        </div>
      ) : (
        <ProtectionForm
          key={id ?? 'new'}
          record={record}
          submitLabel={record ? 'Save changes' : 'Create protection'}
          onSubmit={async (input) => {
            const saved = record ? await assetsApi.updateProtection(record.id, input) : await assetsApi.createProtection(input);
            addToast('success', record ? `Saved ${saved.code}.` : `Created ${saved.code}.`);
            navigate(LIST);
          }}
          onCancel={() => navigate(LIST)}
        />
      )}
      <DeleteRecordDialog target={deleting} onClose={() => setDeleting(null)} onDeleted={() => navigate(LIST)} />
    </div>
  );
}
