import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { formatAbsoluteMYT } from '@/lib/dateTime';
import { cn } from '@/lib/utils';
import { DEFAULT_SITE_ID } from './config';
import { buildSiteEvents } from './eventData';
import { useCanManageSites, useSites } from './hooks';
import { formatCount, getEventGroups, relatedEvents } from './rules';

const SHOWN = 5;

/**
 * Related events and event groups of one event, using its site settings (section 5.4):
 * the grouping distance and the related events time window. `summary` leaves out the group counts and
 * the settings line, for a map popup.
 */
export function RelatedEvents({ eventId, onOpen, summary = false }: { eventId: string; onOpen?: () => void; summary?: boolean }) {
  const all = useMemo(() => buildSiteEvents(), []);
  const { sites } = useSites();
  const canManage = useCanManageSites();
  const target = all.find((event) => event.id === eventId);
  const site = sites.find((item) => item.id === (target?.siteId ?? DEFAULT_SITE_ID));
  const result = useMemo(() => {
    if (!target || !site) return null;
    const groups = getEventGroups(site.id, all, site.groupingDistanceM);
    return {
      related: relatedEvents(target, all, site.groupingDistanceM, site.relatedWindowMin),
      groupCount: groups.length,
      groupSize: groups.find((group) => group.some((event) => event.id === target.id))?.length ?? 0,
    };
  }, [all, target, site]);
  if (!site || !result) return null;

  return (
    <section aria-label="Related events" className={cn('space-y-1.5 text-xs', summary ? 'border-t border-border pt-3' : 'rounded-lg border border-border bg-muted p-2.5')}>
      <h4 className="font-semibold text-foreground">Related events ({result.related.length})</h4>
      {result.related.length === 0 ? (
        <p className="text-muted-foreground">
          No related events within {formatCount(site.groupingDistanceM)} m and {site.relatedWindowMin} min.
        </p>
      ) : (
        <ul className="space-y-1">
          {result.related.slice(0, SHOWN).map((event) => (
            <li key={event.id} className="flex items-center justify-between gap-2">
              <Link to={`/events/${event.id}`} onClick={onOpen} className="font-mono text-link hover:text-link-hover hover:underline">
                {event.id}
              </Link>
              <span className="truncate text-muted-foreground">{formatAbsoluteMYT(event.at)}</span>
            </li>
          ))}
          {result.related.length > SHOWN && <li className="text-muted-foreground">and {result.related.length - SHOWN} more</li>}
        </ul>
      )}
      {!summary && (
        <>
      <p className="text-muted-foreground">
        Event groups on this site: {result.groupCount}. This event is in a group of {result.groupSize}.
      </p>
      <p className="border-t border-border pt-1.5 text-muted-foreground">
        Grouping distance: {formatCount(site.groupingDistanceM)} m ({site.name}). Related events window: {site.relatedWindowMin} min.{' '}
        {canManage && !site.isSystem && (
          <Link to={`/settings/sites/${encodeURIComponent(site.id)}/edit`} onClick={onOpen} className="text-link hover:text-link-hover hover:underline">
            Edit site
          </Link>
        )}
      </p>
        </>
      )}
    </section>
  );
}
