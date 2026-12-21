import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, SearchX } from 'lucide-react';
import { PlainHeader, TableEmpty, TableError, TableLoading } from '@/components/common/TableParts';
import { LayerBadge } from '@/features/assets/LayerBadge';
import { ASSET_MESSAGES } from '@/features/assets/config';
import { useAssetsLoad, useImports } from '@/features/assets/hooks';
import { ImportStatusBadge } from '@/features/assets/ImportStatusBadge';
import { Breadcrumbs } from '@/features/assets/RegisterShell';
import { formatNumber } from '@/features/assets/rules';
import type { ImportJob } from '@/features/assets/types';
import { formatEventDate } from '@/lib/dateTime';

const LIST = '/assets/import';
const COUNTS = [
  ['added', 'Added'],
  ['updated', 'Updated'],
  ['unchanged', 'Unchanged'],
  ['rejected', 'Rejected'],
] as const;
const section = 'overflow-hidden rounded-xl border border-border bg-card shadow-xs';

function Detail({ job }: { job: ImportJob }) {
  // Older imports only carry totals, which belong to their one file.
  const files = job.files ?? job.fileNames.map((name) => ({ name, layer: '', added: job.added, updated: job.updated, unchanged: job.unchanged, rejected: job.rejected }));
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">{formatEventDate(job.at)}</h1>
        <ImportStatusBadge status={job.status} />
      </div>
      <p className="text-xs text-muted-foreground">Uploaded by {job.userName}</p>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {COUNTS.map(([key, label]) => (
          <div key={key} className="rounded-xl border border-border bg-card p-4 shadow-xs">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="font-mono text-2xl font-bold tabular-nums text-foreground">{formatNumber(job[key])}</dd>
          </div>
        ))}
      </dl>
      <section aria-label="Files" className={section}>
        <h2 className="border-b border-border px-4 py-3 text-sm font-semibold text-foreground">Files</h2>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead className="border-b border-border bg-muted">
              <tr>
                <PlainHeader className="pl-4">File</PlainHeader>
                {COUNTS.map(([key, label]) => (
                  <PlainHeader key={key}>{label}</PlainHeader>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {files.map((file) => (
                <tr key={file.name}>
                  <td className="break-all px-2 py-2 pl-4 font-mono">
                    <span className="mr-2">{file.name}</span>
                    <LayerBadge name={file.name} />
                  </td>
                  {COUNTS.map(([key]) => (
                    <td key={key} className="px-2 py-2 font-mono tabular-nums">
                      {formatNumber(file[key])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section aria-label="Rejected rows" className={section}>
        <h2 className="border-b border-border px-4 py-3 text-sm font-semibold text-foreground">Rejected rows</h2>
        {job.rejectedRows.length === 0 ? (
          <p className="p-4 text-xs text-muted-foreground">No rows were rejected.</p>
        ) : (
          <div className="max-h-96 overflow-auto">
            <table className="w-full border-collapse text-xs">
              <thead className="sticky top-0 border-b border-border bg-muted">
                <tr>
                  <PlainHeader className="pl-4">Row number</PlainHeader>
                  <PlainHeader>Code</PlainHeader>
                  <PlainHeader>Reason</PlainHeader>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {job.rejectedRows.map((row, index) => (
                  <tr key={`${row.file}:${row.row}:${index}`}>
                    <td className="px-2 py-2 pl-4 font-mono tabular-nums">{row.row}</td>
                    <td className="px-2 py-2 font-mono">{row.code || <span className="text-muted-foreground">Not set</span>}</td>
                    <td className="px-2 py-2">{row.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

/** Import detail (file A2, section 4 item 5). */
export default function ImportRecordPage() {
  const { id } = useParams();
  const job = useImports().find((entry) => entry.id === id);
  const load = useAssetsLoad();
  useEffect(() => {
    document.title = 'Import | Falcon';
  }, []);
  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-4 pb-16">
      <Breadcrumbs items={[{ label: 'Assets', to: '/assets' }, { label: 'Import', to: LIST }, { label: job ? formatEventDate(job.at) : 'Detail' }]} />
      <Link to={LIST} className="inline-flex items-center gap-1.5 rounded text-xs font-medium text-link hover:underline focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary">
        <ArrowLeft className="size-3.5" />
        Imports
      </Link>
      {load.status === 'loading' ? (
        <TableLoading label="Loading import" />
      ) : load.status === 'error' ? (
        <TableError message={load.message ?? ASSET_MESSAGES.loadFailure} onRetry={load.retry} />
      ) : job ? (
        <Detail job={job} />
      ) : (
        <TableEmpty icon={<SearchX className="size-5" />} title={ASSET_MESSAGES.importNotFound} />
      )}
    </div>
  );
}
