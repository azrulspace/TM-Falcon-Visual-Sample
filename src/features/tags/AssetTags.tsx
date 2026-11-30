import { SeverityBadge } from '@/components/common/StatusBadge';
import { formatAbsoluteMYT } from '@/lib/dateTime';
import { TAG_MESSAGES } from './config';
import { useRiskReview } from './hooks';
import { AssetTagsCard } from './asset/AssetTagsCard';

/** Tags and risk for one asset, shown on the asset detail page. */
export function AssetTags({ asset }: { asset: string }) {
  const { review } = useRiskReview(asset);
  return (
    <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
      <AssetTagsCard assetId={asset} />
      <section aria-label="Risk level" className="rounded-xl border border-border bg-card p-4 text-xs shadow-xs">
        <h3 className="mb-2 text-sm font-semibold text-foreground">Risk level</h3>
        {review ? <SeverityBadge severity={review.level} size="sm" /> : <span className="text-muted-foreground">Not reviewed</span>}
        {review && <p className="mt-2 text-muted-foreground">Last reviewed {formatAbsoluteMYT(review.reviewedAt)} by {review.reviewedBy}</p>}
        <p className="mt-2 text-muted-foreground">{TAG_MESSAGES.riskSafety}</p>
      </section>
    </div>
  );
}
