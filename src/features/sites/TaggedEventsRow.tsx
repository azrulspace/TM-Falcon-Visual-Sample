import { Link } from 'react-router-dom';
import { Tags } from 'lucide-react';
import { ANY_TAG_PARAM } from '@/features/tags/rules';
import { tagsPreview } from '@/features/tags/store';
import { useSiteUsage } from './hooks';
import { formatCount } from './rules';
import type { Site } from './types';

/**
 * Read only "Tagged events: n of m" row linking to the Event inbox filtered by this site and
 * by any tag. Hidden without a tag layer and when no event of the site has a tag.
 */
export function TaggedEventsRow({ site }: { site: Site }) {
  const usage = useSiteUsage(site.id);
  if (!tagsPreview || usage.taggedEvents === 0) return null;
  const query = new URLSearchParams({ siteId: site.id, tags: ANY_TAG_PARAM });
  return (
    <div className="flex items-center gap-2 rounded-xl border border-border bg-card px-4 py-3 text-xs shadow-xs">
      <Tags className="size-4 shrink-0 text-primary" />
      <span className="text-muted-foreground">Tagged events:</span>
      <Link to={`/events?${query.toString()}`} className="rounded font-mono text-link hover:text-link-hover hover:underline focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary">
        {formatCount(usage.taggedEvents)} of {formatCount(usage.events)}
      </Link>
    </div>
  );
}
