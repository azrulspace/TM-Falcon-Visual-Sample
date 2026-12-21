import { useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useToast } from '@/contexts/ToastContext';
import { assetsPreview } from '@/features/assets/store';
import { cn } from '@/lib/utils';
import { buildRecordIndex } from './records';
import { formatCount, recordSiteId, toSiteSaveError } from './rules';
import { formatSiteChecks, type SiteCheckResult } from './siteChecks';
import { sitesApi, useSitesState } from './store';
import type { SiteFailureKind, SiteRecordKind } from './types';

const FAILURES: { value: SiteFailureKind; label: string }[] = [
  { value: 'none', label: 'Normal' },
  { value: 'fail', label: 'Next save fails' },
  { value: 'conflict', label: 'Next save conflicts' },
  { value: 'slow', label: 'Slow network' },
];
// With the asset register, assets and cables move by editing them, and counts follow.
const KINDS: { value: SiteRecordKind; label: string }[] = assetsPreview
  ? [{ value: 'device', label: 'Device' }]
  : [
      { value: 'asset', label: 'Asset' },
      { value: 'device', label: 'Device' },
      { value: 'cable', label: 'Cable' },
    ];
const field = 'mt-1 h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs text-foreground focus:outline-hidden focus:ring-2 focus:ring-primary/40';
const statusClass: Record<SiteCheckResult['status'], string> = {
  PASS: 'text-foreground',
  FAIL: 'border-destructive/40 bg-destructive/10 text-destructive',
  SKIPPED: 'text-muted-foreground',
};

/** Sites entries of Prototype tools (section 6): failures, empty demo site, move a record, site checks. */
export function SitesTools() {
  const doc = useSitesState();
  const { addToast } = useToast();
  const index = useMemo(() => buildRecordIndex(), []);
  const [failure, setFailure] = useState<SiteFailureKind>('none');
  const [kind, setKind] = useState<SiteRecordKind>(KINDS[0].value);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [recordId, setRecordId] = useState('');
  const [busy, setBusy] = useState(false);
  const [checks, setChecks] = useState<SiteCheckResult[] | null>(null);
  const movable = index.records.filter((record) => record.kind === kind && recordSiteId(doc, kind, record.id, record.siteId) === from);
  const stat = kind === 'asset' ? 'assets' : kind === 'device' ? 'devices' : 'cables';

  const run = async (action: () => Promise<string>) => {
    setBusy(true);
    try {
      addToast('success', await action());
    } catch (error) {
      addToast('error', toSiteSaveError(error).message);
    } finally {
      setBusy(false);
      // A one time failure is used up by the save that hit it.
      setFailure((current) => (current === 'slow' ? current : 'none'));
    }
  };

  const counts = checks && {
    pass: checks.filter((row) => row.status === 'PASS').length,
    fail: checks.filter((row) => row.status === 'FAIL').length,
    skipped: checks.filter((row) => row.status === 'SKIPPED').length,
  };

  return (
    <>
      <section className="space-y-2 border-b border-border px-4 py-3">
        <h3 className="text-xs font-semibold text-foreground">Site failure injection</h3>
        <div role="radiogroup" aria-label="Site failure injection" className="grid grid-cols-2 gap-2">
          {FAILURES.map((option) => (
            <label key={option.value} className={cn('flex min-h-9 cursor-pointer items-center gap-2 rounded-md border border-border px-2.5 text-xs', failure === option.value && 'border-primary bg-primary/10')}>
              <input
                type="radio"
                name="site-failure"
                checked={failure === option.value}
                onChange={() => {
                  setFailure(option.value);
                  sitesApi.injectFailure(option.value);
                }}
              />
              {option.label}
            </label>
          ))}
        </div>
      </section>

      <section className="space-y-2 border-b border-border px-4 py-3">
        <h3 className="text-xs font-semibold text-foreground">Sites</h3>
        <Button
          size="sm"
          variant="outline"
          className="h-8 px-3 text-xs"
          disabled={busy}
          onClick={() => run(async () => `Added ${(await sitesApi.addEmptyDemoSite()).name}.`)}
        >
          Add empty demo site
        </Button>
        <fieldset className="space-y-2">
          <legend className="text-xs font-semibold text-foreground">Move a record between sites</legend>
          <div className="grid grid-cols-3 gap-2">
            <label className="text-xs text-muted-foreground">
              Type
              <select
                aria-label="Record type"
                className={field}
                value={kind}
                onChange={(event) => {
                  setKind(event.target.value as SiteRecordKind);
                  setRecordId('');
                }}
              >
                {KINDS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs text-muted-foreground">
              From
              <select
                aria-label="From site"
                className={field}
                value={from}
                onChange={(event) => {
                  setFrom(event.target.value);
                  setRecordId('');
                }}
              >
                <option value="">Choose</option>
                {doc.sites.map((site) => (
                  <option key={site.id} value={site.id}>
                    {site.name} ({formatCount(site.baselineStats[stat])})
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs text-muted-foreground">
              To
              <select aria-label="To site" className={field} value={to} onChange={(event) => setTo(event.target.value)}>
                <option value="">Choose</option>
                {doc.sites
                  .filter((site) => site.id !== from)
                  .map((site) => (
                    <option key={site.id} value={site.id}>
                      {site.name}
                    </option>
                  ))}
              </select>
            </label>
          </div>
          <label className="block text-xs text-muted-foreground">
            Record (optional, moves the mock record too)
            <select aria-label="Record to move" className={field} value={recordId} onChange={(event) => setRecordId(event.target.value)}>
              <option value="">Count only</option>
              {movable.map((record) => (
                <option key={record.id} value={record.id}>
                  {record.id}
                </option>
              ))}
            </select>
          </label>
          <Button
            size="sm"
            className="h-8 px-3 text-xs"
            disabled={busy || !from || !to || from === to}
            onClick={() =>
              run(async () => {
                await sitesApi.moveRecord({ kind, fromSiteId: from, toSiteId: to, recordId: recordId || undefined });
                setRecordId('');
                return 'Record moved.';
              })
            }
          >
            Move record
          </Button>
        </fieldset>
      </section>

      <section className="space-y-2 border-b border-border px-4 py-3">
        <h3 className="text-xs font-semibold text-foreground">Site checks</h3>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            className="h-8 px-3 text-xs"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                setChecks(await sitesApi.runSiteChecks());
              } finally {
                setBusy(false);
              }
            }}
          >
            Run site checks
          </Button>
          {checks && (
            <Button
              size="sm"
              variant="outline"
              className="h-8 px-3 text-xs"
              onClick={() => {
                void navigator.clipboard.writeText(formatSiteChecks(checks));
                addToast('success', 'Check results copied.');
              }}
            >
              Copy site results
            </Button>
          )}
        </div>
        {counts && (
          <p role="status" aria-live="polite" className="text-xs">
            Site checks: {counts.pass} passed, {counts.fail} failed, {counts.skipped} skipped.
          </p>
        )}
        {checks && (
          <ol aria-label="Site check results" className="space-y-1.5">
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
      </section>
    </>
  );
}
