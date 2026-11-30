import { Link } from 'react-router-dom';
import { Tags } from 'lucide-react';
import { tagsPreview } from '@/features/tags/store';
import { useSiteUsage } from './hooks';
import { formatCount } from './rules';
import type { Site } from './types';

/** Read only "Tagged assets: n of m" row linking to the filtered Assets list (S4). Hidden without a tag layer. */
export function TaggedAssetsRow({ site }: { site: Site }) {
  const usage = useSiteUsage(site.id);
  if (!tagsPreview) return null;
  // `tagged=any` is the Assets list filter for "has at least one tag".
  const query = new URLSearchParams({ siteId: site.id, tagged: 'any' });
  return (
    <div className="flex items-center gap-2 rounded-xl border border-border bg-card px-4 py-3 text-xs shadow-xs">
      <Tags className="size-4 shrink-0 text-primary" />
      <span className="text-muted-foreground">Tagged assets:</span>
      <Link to={`/assets/poles?${query.toString()}`} className="rounded font-mono text-link hover:text-link-hover hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary">
        {formatCount(usage.taggedAssets)} of {formatCount(usage.assets)}
      </Link>
    </div>
  );
}
