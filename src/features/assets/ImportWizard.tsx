import { useEffect, useRef, useState } from 'react';
import { ChevronDown, FileArchive, X } from 'lucide-react';
import { SelectInput } from '@/components/common/FormFields';
import { PlainHeader } from '@/components/common/TableParts';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { useToast } from '@/contexts/ToastContext';
import { useSites } from '@/features/sites/hooks';
import { ASSET_CFG, ASSET_MESSAGES } from './config';
import { LayerBadge } from './LayerBadge';
import { assetsApi } from './hooks';
import { reviewFile, siteCodesOf } from './importRules';
import { countLabel, toAssetSaveError } from './rules';

export interface ChosenZip {
  name: string;
  size: number;
}

const STEPS = ['Files', 'Sites', 'Review', 'Confirm'] as const;

const formatSize = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);

function RejectedList({ rows }: { rows: Array<{ row: number; code: string; reason: string }> }) {
  return (
    <table aria-label="Rejected rows" className="w-full border-collapse text-xs">
      <thead className="border-b border-border bg-muted">
        <tr>
          <PlainHeader>Row</PlainHeader>
          <PlainHeader>Code</PlainHeader>
          <PlainHeader>Reason</PlainHeader>
        </tr>
      </thead>
      <tbody className="divide-y divide-border">
        {rows.map((row, index) => (
          <tr key={`${row.row}:${index}`}>
            <td className="px-2 py-2 font-mono tabular-nums">{row.row}</td>
            <td className="px-2 py-2 font-mono">{row.code || <span className="text-muted-foreground">Not set</span>}</td>
            <td className="px-2 py-2">{row.reason}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/**
 * The import in four steps: files, a site for each site code, a review of the changes and the
 * confirmation. Nothing is written before the Import button. Cancel records a cancelled import.
 */
export function ImportWizard({ files, onRemove, onClose }: { files: ChosenZip[]; onRemove: (name: string) => void; onClose: () => void }) {
  const { sites } = useSites();
  const { addToast } = useToast();
  const [step, setStep] = useState(0);
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const names = files.map((file) => file.name);
  const codes = siteCodesOf(names);
  const reviews = names.map(reviewFile);
  const total = (key: 'added' | 'updated' | 'unchanged' | 'rejected') => reviews.reduce((sum, review) => sum + review[key], 0);
  const sitesDone = codes.every((code) => sites.some((site) => site.id === chosen[code]));
  const busy = progress !== null || cancelling;

  useEffect(() => {
    heading.current?.focus();
  }, [step]);

  const cancel = async () => {
    setCancelling(true);
    try {
      await assetsApi.cancelImport(names);
      addToast('info', 'Import cancelled. Nothing was written.');
      onClose();
    } catch (caught) {
      setError(toAssetSaveError(caught).message);
      setCancelling(false);
    }
  };

  const run = async () => {
    setError('');
    // Processing is simulated: each file takes one step of the progress bar.
    for (let index = 0; index < files.length; index += 1) {
      setProgress(index);
      await new Promise((resolve) => setTimeout(resolve, ASSET_CFG.simulatedLatencyMs));
    }
    setProgress(files.length);
    try {
      const job = await assetsApi.runImport({ fileNames: names, sites: chosen });
      addToast('success', `Import completed. ${countLabel(job.added, 'record')} added and ${countLabel(job.updated, 'record')} updated.`);
      onClose();
    } catch (caught) {
      setError(toAssetSaveError(caught).message);
      setProgress(null);
    }
  };

  const button = 'h-9 px-4 text-xs';

  return (
    <section aria-label="Import wizard" className="max-w-3xl space-y-4 rounded-xl border border-border bg-card p-4 text-xs shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 ref={heading} tabIndex={-1} className="text-sm font-semibold text-foreground outline-hidden">
          Step {step + 1} of {STEPS.length}: {STEPS[step]}
        </h2>
        <ol aria-label="Import steps" className="flex items-center gap-3 text-muted-foreground">
          {STEPS.map((label, index) => (
            <li key={label} aria-current={index === step ? 'step' : undefined} className={index === step ? 'font-semibold text-primary' : undefined}>
              {label}
            </li>
          ))}
        </ol>
      </div>

      {step === 0 && (
        <ul aria-label="Chosen files" className="divide-y divide-border rounded-lg border border-border">
          {files.map((file) => (
            <li key={file.name} className="flex items-center gap-2 px-3 py-2">
              <FileArchive className="size-3.5 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1 truncate font-mono">{file.name}</span>
              <span className="shrink-0 tabular-nums text-muted-foreground">{formatSize(file.size)}</span>
              <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove ${file.name}`} onClick={() => onRemove(file.name)}>
                <X className="size-3.5" />
              </Button>
            </li>
          ))}
        </ul>
      )}

      {step === 1 && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {codes.map((code) => (
            <SelectInput
              key={code}
              label={`Site for ${code}`}
              value={chosen[code] ?? ''}
              onChange={(siteId) => setChosen((current) => ({ ...current, [code]: siteId }))}
              options={[{ value: '', label: 'Choose a site' }, ...sites.map((site) => ({ value: site.id, label: site.name }))]}
            />
          ))}
        </div>
      )}

      {step === 2 && (
        <div className="space-y-3">
          {reviews.map((review) => (
            <div key={review.name} className="rounded-lg border border-border">
              <div className="space-y-1 px-3 py-2">
                <p className="flex flex-wrap items-center gap-2 font-mono font-semibold text-foreground">
                  {review.name}
                  <LayerBadge name={review.name} />
                </p>
                <p className="tabular-nums text-muted-foreground">
                  Added {review.added}, Updated {review.updated}, Unchanged {review.unchanged}, Rejected {review.rejected}
                </p>
              </div>
              {review.rejected > 0 && (
                <Collapsible className="border-t border-border">
                  <CollapsibleTrigger className="group flex w-full items-center gap-1.5 px-3 py-2 text-left text-link outline-hidden hover:underline focus-visible:ring-1 focus-visible:ring-primary">
                    <ChevronDown className="size-3.5 transition-transform group-data-[state=open]:rotate-180" />
                    Show rejected rows ({review.rejected})
                  </CollapsibleTrigger>
                  <CollapsibleContent className="overflow-x-auto border-t border-border">
                    <RejectedList rows={review.rejectedRows} />
                  </CollapsibleContent>
                </Collapsible>
              )}
            </div>
          ))}
          <p className="font-semibold text-foreground">Nothing is written until you confirm.</p>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-2">
          <p className="text-foreground">
            Import {countLabel(files.length, 'file')}: {total('added')} added, {total('updated')} updated, {total('unchanged')} unchanged and {total('rejected')} rejected.
          </p>
          {progress !== null && (
            <div className="space-y-1">
              <div role="progressbar" aria-label="Import progress" aria-valuemin={0} aria-valuemax={files.length} aria-valuenow={progress} className="h-2 overflow-hidden rounded-full bg-muted">
                <div className="h-full bg-primary transition-all" style={{ width: `${(progress / files.length) * 100}%` }} />
              </div>
              <p role="status" className="text-muted-foreground">
                Processing {Math.min(progress + 1, files.length)} of {files.length}
              </p>
            </div>
          )}
        </div>
      )}

      {error && (
        <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-destructive">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-3.5">
        <Button type="button" variant="outline" className={button} disabled={busy} onClick={cancel}>
          Cancel
        </Button>
        {step > 0 && (
          <Button type="button" variant="outline" className={button} disabled={busy} onClick={() => setStep(step - 1)}>
            Back
          </Button>
        )}
        {step < 3 ? (
          <Button type="button" className={`${button} font-semibold`} disabled={busy || (step === 1 && !sitesDone)} onClick={() => setStep(step + 1)}>
            Next
          </Button>
        ) : (
          <Button type="button" className={`${button} font-semibold`} disabled={busy || !sitesDone} onClick={run}>
            {busy && !cancelling ? 'Importing' : error === ASSET_MESSAGES.importFailed ? 'Retry' : 'Import'}
          </Button>
        )}
      </div>
    </section>
  );
}
