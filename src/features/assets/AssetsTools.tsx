import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useToast } from '@/contexts/ToastContext';
import { DEFAULT_SITE_ID } from '@/features/sites/config';
import { sitesApi } from '@/features/sites/store';
import { tagsApi, tagsPreview } from '@/features/tags/store';
import { cn } from '@/lib/utils';
import { formatAssetChecks, runAssetChecks } from './assetChecks';
import { toAssetSaveError } from './rules';
import { assetsApi } from './store';
import type { AssetFailureKind } from './types';

const FAILURES: { value: AssetFailureKind; label: string }[] = [
  { value: 'none', label: 'Normal' },
  { value: 'fail', label: 'Next save fails' },
  { value: 'conflict', label: 'Next save conflicts' },
  { value: 'slow', label: 'Slow network' },
];

const statusClass: Record<'PASS' | 'FAIL' | 'SKIPPED', string> = {
  PASS: 'text-foreground',
  FAIL: 'border-destructive/40 bg-destructive/10 text-destructive',
  SKIPPED: 'text-muted-foreground',
};

interface Row {
  id: string;
  title: string;
  status: 'PASS' | 'FAIL' | 'SKIPPED';
  reason: string;
}

interface Group {
  name: string;
  rows: Row[];
}

const count = (rows: Row[], status: Row['status']) => rows.filter((row) => row.status === status).length;

async function addDemoAssets(): Promise<string> {
  const snapshot = assetsApi.getSnapshot();
  const site = sitesApi.getSite(DEFAULT_SITE_ID)!;
  const taken = new Set(snapshot.assets.map((asset) => asset.code));
  const tags = tagsPreview ? tagsApi.getSnapshot().tags.filter((tag) => tag.status === 'Active' && tag.scopes.includes('Asset')) : [];
  const codes: string[] = [];
  for (let number = 1; codes.length < 5; number += 1) {
    const code = `DEMO_${String(number).padStart(3, '0')}`;
    if (taken.has(code)) continue;
    const index = codes.length;
    const asset = await assetsApi.createAsset({
      code,
      name: code,
      categoryCode: 'FDP',
      siteId: site.id,
      parentId: null,
      featureStateCode: 'ASB',
      lat: Number((site.lat + index * 0.0004).toFixed(6)),
      lng: Number((site.lng + index * 0.0004).toFixed(6)),
      note: 'Demo asset',
    });
    if (tags.length) await tagsApi.addAssetTags(asset.id, [tags[index % tags.length].id, tags[(index + 1) % tags.length].id]);
    codes.push(code);
  }
  return `Added ${codes[0]} to ${codes[codes.length - 1]} with tags.`;
}

/** Asset entries of Prototype tools: failures, demo assets and "Run asset checks". */
export function AssetsTools() {
  const { addToast } = useToast();
  const [failure, setFailure] = useState<AssetFailureKind>('none');
  const [busy, setBusy] = useState(false);
  const [groups, setGroups] = useState<Group[] | null>(null);

  const runChecks = async () => {
    setBusy(true);
    try {
      const next: Group[] = [{ name: 'Asset checks', rows: await runAssetChecks() }];
      if (tagsPreview) next.push({ name: 'Tag connection checks', rows: await tagsApi.runConnectionChecks() });
      next.push({ name: 'Site checks', rows: await sitesApi.runSiteChecks() });
      setGroups(next);
    } finally {
      setBusy(false);
    }
  };

  const demo = async () => {
    setBusy(true);
    try {
      addToast('success', await addDemoAssets());
    } catch (error) {
      addToast('error', toAssetSaveError(error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <section className="space-y-2 border-b border-border px-4 py-3">
        <h3 className="text-xs font-semibold text-foreground">Asset failure injection</h3>
        <div role="radiogroup" aria-label="Asset failure injection" className="grid grid-cols-2 gap-2">
          {FAILURES.map((option) => (
            <label key={option.value} className={cn('flex min-h-9 cursor-pointer items-center gap-2 rounded-md border border-border px-2.5 text-xs', failure === option.value && 'border-primary bg-primary/10')}>
              <input
                type="radio"
                name="asset-failure"
                checked={failure === option.value}
                onChange={() => {
                  setFailure(option.value);
                  assetsApi.injectFailure(option.value);
                }}
              />
              {option.label}
            </label>
          ))}
        </div>
      </section>

      <section className="space-y-2 border-b border-border px-4 py-3">
        <h3 className="text-xs font-semibold text-foreground">Assets</h3>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" className="h-8 px-3 text-xs" disabled={busy} onClick={demo}>
            Add 5 demo assets with tags
          </Button>
          <Button size="sm" className="h-8 px-3 text-xs" disabled={busy} onClick={runChecks}>
            Run asset checks
          </Button>
          {groups && (
            <Button
              size="sm"
              variant="outline"
              className="h-8 px-3 text-xs"
              onClick={() => {
                void navigator.clipboard.writeText(groups.map((group) => `${group.name}\n${formatAssetChecks(group.rows)}`).join('\n\n'));
                addToast('success', 'Check results copied.');
              }}
            >
              Copy all results
            </Button>
          )}
        </div>
        <p className="text-xs text-muted-foreground">Checks run on isolated copies of the seed data. Your data is not changed.</p>
        {groups?.map((group) => (
          <div key={group.name} className="space-y-1.5">
            <p role="status" aria-live="polite" className="text-xs font-semibold text-foreground">
              {group.name}: {count(group.rows, 'PASS')} passed, {count(group.rows, 'FAIL')} failed, {count(group.rows, 'SKIPPED')} skipped.
            </p>
            <ol aria-label={`${group.name} results`} className="space-y-1.5">
              {/* Passing rows of the other tools stay folded away: their own buttons list them. */}
              {group.rows
                .filter((row) => group.name === 'Asset checks' || row.status !== 'PASS')
                .map((row) => (
                  <li key={row.id} className="rounded-md border border-border p-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-semibold">{row.id}</span>
                      <Badge variant="outline" className={statusClass[row.status]}>
                        {row.status}
                      </Badge>
                    </div>
                    <p className="mt-1 text-foreground">{row.title}</p>
                    <p className="text-muted-foreground">{row.reason}</p>
                  </li>
                ))}
            </ol>
          </div>
        ))}
      </section>
    </>
  );
}
