import { SITE_MESSAGES } from './config';
import { useSites } from './hooks';
import { formatCount } from './rules';
import type { SiteStats } from './types';

/** "This site no longer exists." for a URL that carries a deleted site id. */
export function UnknownSiteNotice({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <div role="status" className="rounded-lg border border-status-info-border bg-status-info-tint px-3 py-2 text-xs text-status-info">
      {SITE_MESSAGES.unknownSite}
    </div>
  );
}

/** Says how the register count relates to the records a prototype list actually holds. */
export function SiteScopeNote({ siteId, stat }: { siteId: string | null; stat: keyof SiteStats }) {
  const { getSite } = useSites();
  const site = siteId ? getSite(siteId) : undefined;
  if (!site) return null;
  return (
    <p role="status" className="text-xs text-muted-foreground">
      {site.name}: the site register counts {formatCount(site.baselineStats[stat])} {site.baselineStats[stat] === 1 ? stat.slice(0, -1) : stat}. This list shows the records held in the prototype data.
    </p>
  );
}
