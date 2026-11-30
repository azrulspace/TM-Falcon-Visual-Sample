import { useTags } from '../hooks';
import { formatAbsoluteMYT } from '@/lib/dateTime';
import { assetLabel, bulkSummaryText } from '../rules';
import type { BulkAction } from '../types';

function Group({ title, ids, reason }: { title: string; ids: string[]; reason?: Map<string, string> }) {
  if (!ids.length) return null;
  return (
    <div className="space-y-1">
      <p className="font-semibold text-foreground">{title}</p>
      <ul className="max-h-28 overflow-auto rounded-md border border-border p-2">
        {ids.map((id) => (
          <li key={id} className="font-mono">
            {assetLabel(id)}
            {reason?.get(id) && <span className="font-sans text-muted-foreground"> ({reason.get(id)})</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Read only view of one BulkAction record, used after applying and from asset history. */
export function BulkSummary({ bulk, showMeta = false }: { bulk: BulkAction; showMeta?: boolean }) {
  const { doc } = useTags();
  const lines = bulkSummaryText(doc, bulk);
  const reasons = new Map(bulk.skippedAssets.map((item) => [item.assetId, item.reason]));
  return (
    <div className="space-y-3 text-xs">
      {showMeta && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
          <dt className="text-muted-foreground">Who</dt>
          <dd>{bulk.actor}</dd>
          <dt className="text-muted-foreground">When</dt>
          <dd>{formatAbsoluteMYT(bulk.at)}</dd>
          <dt className="text-muted-foreground">Tag</dt>
          <dd>{lines.tagName}</dd>
          <dt className="text-muted-foreground">Requested</dt>
          <dd>
            {bulk.requestedAssetIds.length} {bulk.requestedAssetIds.length === 1 ? 'asset' : 'assets'}
          </dd>
        </dl>
      )}
      <div role="status" aria-live="polite" className="space-y-1 rounded-lg border border-border bg-muted p-3 text-foreground">
        {lines.counts.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>
      <Group title={bulk.kind === 'add' ? 'Added' : 'Removed'} ids={bulk.appliedAssetIds} />
      <Group title="Already tagged" ids={bulk.alreadyTaggedAssetIds} />
      <Group title="Did not have this tag" ids={bulk.notTaggedAssetIds} />
      <Group title="Skipped" ids={bulk.skippedAssets.map((item) => item.assetId)} reason={reasons} />
    </div>
  );
}
