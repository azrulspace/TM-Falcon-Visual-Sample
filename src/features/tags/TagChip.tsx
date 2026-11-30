import { Link } from 'react-router-dom';
import { Cpu, Loader2, Pause, X } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { formatAbsoluteMYT } from '@/lib/dateTime';
import { cn } from '@/lib/utils';
import { useUiMode } from '@/hooks/useUiMode';
import { useTagSites } from '@/features/sites/hooks';
import { useCan, useTagUsage, useTags } from './hooks';
import { formatScopes } from './rules';
import { TagStatusBadge } from './TagStatusBadge';
import { TagUsageLink } from './TagUsageLink';
import type { AssetTagLink, EventTagLink } from './types';

/**
 * The one tag chip used everywhere (section 3.10 item 4).
 * Shows the current name by id, a quiet device marker for device detected links,
 * and opens a popover with status, source, usage counts and, for Admin, a link to Tag Management.
 */
export function TagChip({
  tagId,
  link,
  onRemove,
  saving = false,
  className,
}: {
  tagId: string;
  link?: AssetTagLink | EventTagLink;
  onRemove?: () => void;
  saving?: boolean;
  className?: string;
}) {
  const { getTag } = useTags();
  const usage = useTagUsage(tagId);
  const usedIn = useTagSites(tagId);
  const canManage = useCan('tagmanagement.view');
  const { isTablet } = useUiMode();
  const tag = getTag(tagId);
  if (!tag) return null;
  const detected = link?.source === 'Device detected';
  const lastDetectedAt = link && 'lastDetectedAt' in link ? link.lastDetectedAt : undefined;

  return (
    <span
      className={cn(
        'group/chip inline-flex h-6 max-w-full items-center rounded-full border border-border bg-background text-xs text-foreground',
        tag.status === 'Inactive' && 'bg-muted text-muted-foreground',
        saving && 'opacity-60',
        className,
      )}
    >
      <Popover>
        <PopoverTrigger
          render={
            <button
              type="button"
              aria-label={`${tag.name}${tag.status === 'Inactive' ? ', inactive' : ''}${detected ? ', detected by a device' : ''}. Show tag details.`}
              className={cn('inline-flex h-full min-w-0 items-center gap-1 rounded-full pl-2 outline-none focus-visible:ring-1 focus-visible:ring-primary', onRemove ? 'pr-1' : 'pr-2')}
            />
          }
        >
          {detected && (
            <span title="Detected by a device" className="inline-flex">
              <Cpu className="size-3 shrink-0 text-muted-foreground" strokeWidth={1.5} aria-hidden="true" />
            </span>
          )}
          {tag.status === 'Inactive' && (
            <span title="Inactive" className="inline-flex">
              <Pause className="size-3 shrink-0" strokeWidth={1.5} aria-hidden="true" />
            </span>
          )}
          <span className="truncate" title={tag.name}>
            {tag.name}
          </span>
          {tag.status === 'Pending' && <span className="text-muted-foreground">(pending)</span>}
          {saving && <Loader2 className="size-3 shrink-0 animate-spin text-muted-foreground" aria-label="Saving" />}
        </PopoverTrigger>
        <PopoverContent align="start" className="w-64 border border-border text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-foreground">{tag.name}</span>
            <TagStatusBadge status={tag.status} />
          </div>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5">
            <dt className="text-muted-foreground">Tag source</dt>
            <dd>{tag.source}</dd>
            <dt className="text-muted-foreground">Used on</dt>
            <dd>{formatScopes(tag.scopes)}</dd>
            {link && (
              <>
                <dt className="text-muted-foreground">Source</dt>
                <dd>{link.source}</dd>
                <dt className="text-muted-foreground">Added by</dt>
                <dd>{link.addedBy}</dd>
                <dt className="text-muted-foreground">Added</dt>
                <dd>{formatAbsoluteMYT(link.addedAt)}</dd>
              </>
            )}
            {lastDetectedAt && (
              <>
                <dt className="text-muted-foreground">Last detected</dt>
                <dd>{formatAbsoluteMYT(lastDetectedAt)}</dd>
              </>
            )}
            <dt className="text-muted-foreground">Assets</dt>
            <dd>
              <TagUsageLink kind="assets" tagId={tag.id} tagName={tag.name} count={usage.assets} />
            </dd>
            <dt className="text-muted-foreground">Events</dt>
            <dd>
              <TagUsageLink kind="events" tagId={tag.id} tagName={tag.name} count={usage.events} />
            </dd>
          </dl>
          {usedIn.length > 0 && <p className="text-muted-foreground">Used in: {usedIn.map((site) => `${site.name} ${site.count}`).join(', ')}</p>}
          {tag.status === 'Inactive' && <p className="text-muted-foreground">This tag is deactivated. It is no longer suggested.</p>}
          {canManage && (
            <Link to={`/settings/tags?q=${encodeURIComponent(tag.name)}`} className="text-link hover:text-link-hover hover:underline">
              Open in Tag Management
            </Link>
          )}
        </PopoverContent>
      </Popover>
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          disabled={saving}
          aria-label={`Remove tag ${tag.name}`}
          className={cn(
            'mr-0.5 inline-flex size-5 items-center justify-center rounded-full text-muted-foreground opacity-0 outline-none transition-opacity hover:bg-muted hover:text-foreground focus-visible:opacity-100 focus-visible:ring-1 focus-visible:ring-primary group-hover/chip:opacity-100 group-focus-within/chip:opacity-100 [@media(pointer:coarse)]:opacity-100',
            isTablet && 'size-11 opacity-100',
          )}
        >
          <X className="size-3" strokeWidth={1.5} />
        </button>
      )}
    </span>
  );
}
