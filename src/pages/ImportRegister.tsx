import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Upload } from 'lucide-react';
import { useAssetPermissions, useAssetsLoad, useImports } from '@/features/assets/hooks';
import { ImportDropZone } from '@/features/assets/ImportDropZone';
import { validateZips } from '@/features/assets/importRules';
import { ImportStatusBadge } from '@/features/assets/ImportStatusBadge';
import { ImportWizard, type ChosenZip } from '@/features/assets/ImportWizard';
import { importPath } from '@/features/assets/paths';
import { RecordTable, type RecordColumn } from '@/features/assets/RecordTable';
import { RegisterShell } from '@/features/assets/RegisterShell';
import { countLabel, formatNumber, pageOf } from '@/features/assets/rules';
import type { ImportJob } from '@/features/assets/types';
import { formatEventDate } from '@/lib/dateTime';

const number = (value: number) => <span className="font-mono tabular-nums">{formatNumber(value)}</span>;

const COLUMNS: RecordColumn<ImportJob>[] = [
  {
    key: 'date',
    label: 'Date',
    render: (job) => (
      <Link to={importPath(job.id)} onClick={(event) => event.stopPropagation()} className="rounded text-link hover:text-link-hover hover:underline focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary">
        {formatEventDate(job.at)}
      </Link>
    ),
  },
  { key: 'user', label: 'Uploaded by', render: (job) => job.userName },
  { key: 'files', label: 'Files', render: (job) => <span className="whitespace-normal break-all">{job.fileNames.join(', ')}</span> },
  { key: 'status', label: 'Status', render: (job) => <ImportStatusBadge status={job.status} /> },
  { key: 'added', label: 'Added', render: (job) => number(job.added) },
  { key: 'updated', label: 'Updated', render: (job) => number(job.updated) },
  { key: 'unchanged', label: 'Unchanged', render: (job) => number(job.unchanged) },
  { key: 'rejected', label: 'Rejected', render: (job) => number(job.rejected) },
];

/** The Import tab (file A2, section 4). The import itself is simulated in the browser. */
export default function ImportRegister() {
  const imports = useImports();
  const load = useAssetsLoad();
  const { canAdmin } = useAssetPermissions();
  const navigate = useNavigate();
  const [files, setFiles] = useState<ChosenZip[]>([]);
  const [error, setError] = useState('');
  const [pageNumber, setPageNumber] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const { rows, page } = useMemo(() => pageOf(imports, pageNumber, pageSize), [imports, pageNumber, pageSize]);

  const choose = (added: File[]) => {
    if (!added.length) return;
    const next = [...files.filter((file) => !added.some((item) => item.name === file.name)), ...added.map((file) => ({ name: file.name, size: file.size }))];
    const problem = validateZips(next);
    setError(problem ?? '');
    if (!problem) setFiles(next);
  };

  return (
    <RegisterShell tab="import" intro="Upload the NEPS zipped shapefiles. You pick a site for each site code and check the changes before anything is written." writes={canAdmin}>
      <div className="space-y-5">
        {canAdmin ? (
          <>
            <ImportDropZone onFiles={choose} error={error} />
            {files.length > 0 && (
              <ImportWizard
                files={files}
                onRemove={(name) => {
                  setFiles((current) => current.filter((file) => file.name !== name));
                  setError('');
                }}
                onClose={() => {
                  setFiles([]);
                  setError('');
                  setPageNumber(1);
                }}
              />
            )}
          </>
        ) : (
          <p className="text-xs text-muted-foreground">Only an Admin can import files.</p>
        )}
        <div className="space-y-2">
          <h2 className="text-sm font-semibold text-foreground">Imports</h2>
          <RecordTable
            label="Imports"
            rows={rows}
            columns={COLUMNS}
            onOpen={(job) => navigate(importPath(job.id))}
            load={load}
            empty={{ icon: <Upload className="size-5" />, title: 'No imports yet.' }}
            summary={countLabel(imports.length, 'record')}
            page={page}
            pageSize={pageSize}
            total={imports.length}
            noun={['record', 'records']}
            onPage={setPageNumber}
            onPageSize={(size) => {
              setPageSize(size);
              setPageNumber(1);
            }}
          />
        </div>
      </div>
    </RegisterShell>
  );
}
