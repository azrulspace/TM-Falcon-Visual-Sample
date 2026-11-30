import { useMemo, useRef, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { useAppContext } from '@/contexts/AppContext';
import { useAssets } from '@/contexts/AssetsContext';
import { useToast } from '@/contexts/ToastContext';
import { formatAbsoluteMYT } from '@/lib/dateTime';
import { cn } from '@/lib/utils';
import { formatConnectionChecks } from './connectionChecks';
import { useTagSession, useTagStorageStatus, useTags } from './hooks';
import { assetLabel, tagErrorMessage } from './rules';
import { tagsApi } from './store';
import { AssetsTools } from '@/features/assets/AssetsTools';
import { assetsApi, assetsPreview, useAssetsSnapshot } from '@/features/assets/store';
import { DEFAULT_SITE_ID } from '@/features/sites/config';
import { SitesTools } from '@/features/sites/SitesTools';
import { sitesApi, sitesPreview } from '@/features/sites/store';
import type { ConnectionCheckResult, FailureKind } from './types';

const ROLE_OPTIONS = [
  { role: 'Admin', label: 'Admin (sample)' },
  { role: 'Operator', label: 'Operator (sample)' },
  { role: 'Viewer', label: 'Viewer (sample)' },
] as const;

const FAILURE_OPTIONS: { value: FailureKind; label: string }[] = [
  { value: 'none', label: 'Normal' },
  { value: 'fail', label: 'Next save fails' },
  { value: 'conflict', label: 'Next save conflicts' },
  { value: 'slow', label: 'Slow network' },
];

const fieldClass = 'h-9 w-full rounded-md border border-border bg-background px-2.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2 border-b border-border px-4 py-3">
      <h3 className="text-xs font-semibold text-foreground">{title}</h3>
      {children}
    </section>
  );
}

const statusClass: Record<ConnectionCheckResult['status'], string> = {
  PASS: 'text-foreground',
  FAIL: 'border-destructive/40 bg-destructive/10 text-destructive',
  SKIPPED: 'text-muted-foreground',
};

/**
 * Prototype tools (section 3.8): role switch, reset, failure injection, device detection,
 * export and import, storage status and the connection checks. Available to every role.
 */
export function PrototypeToolsSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { setAccountLabel } = useAppContext();
  const { role } = useTagSession();
  const { poles } = useAssets();
  const register = useAssetsSnapshot();
  const { active } = useTags();
  const status = useTagStorageStatus();
  const { addToast } = useToast();
  const [assetId, setAssetId] = useState('');
  const [tagId, setTagId] = useState('');
  const [importError, setImportError] = useState('');
  const [checks, setChecks] = useState<ConnectionCheckResult[] | null>(null);
  const [running, setRunning] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  // The first assets of the default site, which include every seeded tagged asset.
  const assets = useMemo(
    () =>
      assetsPreview
        ? register.assets
            .filter((asset) => !asset.deleted && asset.siteId === DEFAULT_SITE_ID)
            .slice(0, 200)
            .map((asset) => ({ id: asset.id, label: asset.code }))
        : poles.filter((pole) => pole.lifecycle !== 'Deleted').map((pole) => ({ id: pole.identifier, label: pole.identifier })),
    [poles, register],
  );

  const detect = async () => {
    try {
      const outcome = await tagsApi.simulateDeviceDetection(assetId, tagId);
      const name = active.find((tag) => tag.id === tagId)?.name ?? 'Tag';
      addToast('success', outcome === 'added' ? `${name} detected on ${assetLabel(assetId)}.` : `Last detected time updated for ${name} on ${assetLabel(assetId)}.`);
    } catch (error) {
      addToast('error', tagErrorMessage(error));
    }
  };

  const exportJson = () => {
    const blob = new Blob([tagsApi.exportJson()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'falcon_tags_demo.json';
    anchor.click();
    URL.revokeObjectURL(url);
    addToast('success', 'Tag data exported.');
  };

  const importJson = async (file: File | undefined) => {
    if (!file) return;
    setImportError('');
    try {
      tagsApi.importJson(await file.text());
      addToast('success', 'Tag data imported.');
    } catch (error) {
      setImportError(tagErrorMessage(error));
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const runChecks = async () => {
    setRunning(true);
    try {
      setChecks(await tagsApi.runConnectionChecks());
    } finally {
      setRunning(false);
    }
  };

  const counts = checks && {
    pass: checks.filter((row) => row.status === 'PASS').length,
    fail: checks.filter((row) => row.status === 'FAIL').length,
    skipped: checks.filter((row) => row.status === 'SKIPPED').length,
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-[420px]">
        <SheetHeader>
          <SheetTitle>Prototype tools</SheetTitle>
          <SheetDescription>Tag, site and asset data are saved in this browser only. These tools exist for demos and reviews.</SheetDescription>
        </SheetHeader>

        <Section title="Role">
          <div role="radiogroup" aria-label="Role" className="flex flex-wrap gap-2">
            {ROLE_OPTIONS.map((option) => (
              <Button
                key={option.role}
                role="radio"
                aria-checked={role === option.role}
                size="sm"
                variant={role === option.role ? 'default' : 'outline'}
                className="h-8 px-3 text-xs"
                onClick={() => {
                  setAccountLabel(option.label);
                  addToast('info', `Signed in as ${option.label}.`);
                }}
              >
                {option.role}
              </Button>
            ))}
          </div>
        </Section>

        <Section title="Data">
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              className="h-8 px-3 text-xs"
              onClick={() => {
                tagsApi.resetToSeed();
                sitesApi.resetToSeed();
                assetsApi.resetToSeed();
                addToast('success', 'Tag, site and asset data reset to the seed.');
              }}
            >
              Reset data to seed
            </Button>
            <Button size="sm" variant="outline" className="h-8 px-3 text-xs" onClick={exportJson}>
              Export JSON
            </Button>
            <Button size="sm" variant="outline" className="h-8 px-3 text-xs" onClick={() => fileRef.current?.click()}>
              Import JSON
            </Button>
            <input ref={fileRef} type="file" accept="application/json,.json" className="sr-only" aria-label="Import tag data file" onChange={(event) => importJson(event.target.files?.[0])} />
          </div>
          {importError && (
            <p role="alert" className="text-xs text-destructive">
              {importError}
            </p>
          )}
        </Section>

        <Section title="Tag failure injection">
          <div role="radiogroup" aria-label="Tag failure injection" className="grid grid-cols-2 gap-2">
            {FAILURE_OPTIONS.map((option) => (
              <label key={option.value} className={cn('flex min-h-9 cursor-pointer items-center gap-2 rounded-md border border-border px-2.5 text-xs', status.failure === option.value && 'border-primary bg-primary/10')}>
                <input type="radio" name="tag-failure" checked={status.failure === option.value} onChange={() => tagsApi.injectFailure(option.value)} />
                {option.label}
              </label>
            ))}
          </div>
        </Section>

        <Section title="Simulate device detection">
          <label className="block text-xs text-muted-foreground">
            Asset
            <select className={cn(fieldClass, 'mt-1')} value={assetId} onChange={(event) => setAssetId(event.target.value)}>
              <option value="">Choose an asset</option>
              {assets.map((asset) => (
                <option key={asset.id} value={asset.id}>
                  {asset.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs text-muted-foreground">
            Tag (active asset tags only)
            <select className={cn(fieldClass, 'mt-1')} value={tagId} onChange={(event) => setTagId(event.target.value)}>
              <option value="">Choose a tag</option>
              {active.filter((tag) => tag.scopes.includes('Asset')).map((tag) => (
                <option key={tag.id} value={tag.id}>
                  {tag.name}
                </option>
              ))}
            </select>
          </label>
          <Button size="sm" className="h-8 px-3 text-xs" disabled={!assetId || !tagId} onClick={detect}>
            Detect as System
          </Button>
        </Section>

        <Section title="Storage status">
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
            <dt className="text-muted-foreground">Key</dt>
            <dd className="font-mono">{status.key}</dd>
            <dt className="text-muted-foreground">Schema version</dt>
            <dd className="font-mono">{status.schemaVersion}</dd>
            <dt className="text-muted-foreground">Size</dt>
            <dd className="font-mono">{(status.sizeBytes / 1024).toFixed(1)} KB</dd>
            <dt className="text-muted-foreground">Last write</dt>
            <dd>{formatAbsoluteMYT(status.lastWriteAt)}</dd>
          </dl>
          {status.notice && <p className="text-xs text-muted-foreground">{status.notice}</p>}
        </Section>

        {assetsPreview && <AssetsTools />}

        {sitesPreview && <SitesTools />}

        <Section title="Connection checks">
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" className="h-8 px-3 text-xs" disabled={running} onClick={runChecks}>
              {running ? 'Running checks' : 'Run connection checks'}
            </Button>
            {checks && (
              <Button
                size="sm"
                variant="outline"
                className="h-8 px-3 text-xs"
                onClick={() => {
                  void navigator.clipboard.writeText(formatConnectionChecks(checks));
                  addToast('success', 'Check results copied.');
                }}
              >
                Copy results
              </Button>
            )}
          </div>
          <p className="text-xs text-muted-foreground">Checks run on an isolated copy of the seed data. Your data is not changed.</p>
          {counts && (
            <p role="status" aria-live="polite" className="text-xs">
              {counts.pass} passed, {counts.fail} failed, {counts.skipped} skipped.
            </p>
          )}
          {checks && (
            <ol className="space-y-1.5">
              {checks.map((row) => (
                <li key={row.id} className="rounded-md border border-border p-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold">{row.id}</span>
                    <Badge variant="outline" className={statusClass[row.status]}>
                      {row.status}
                    </Badge>
                    <span className="text-muted-foreground">{row.kind}</span>
                  </div>
                  <p className="mt-1 text-foreground">{row.title}</p>
                  <p className="text-muted-foreground">{row.reason}</p>
                </li>
              ))}
            </ol>
          )}
        </Section>
      </SheetContent>
    </Sheet>
  );
}
