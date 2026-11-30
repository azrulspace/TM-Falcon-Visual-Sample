import { SeverityBadge } from '@/components/common/StatusBadge';
import { useRiskReview } from '../hooks';

/** The asset risk level a person recorded, or "Not reviewed". Never derived from tags. */
export function AssetRiskBadge({ assetId }: { assetId: string }) {
  const { review } = useRiskReview(assetId);
  return review ? <SeverityBadge severity={review.level} size="sm" /> : <span className="text-muted-foreground">Not reviewed</span>;
}
