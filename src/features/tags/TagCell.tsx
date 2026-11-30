import { useRef, useState, type SyntheticEvent } from 'react';
import { Cpu, Pause } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { useAssetTags, useEventTags, type ResolvedLink } from './hooks';
import { assetLabel, plural } from './rules';
import { TagChip } from './TagChip';
import type { AssetTagLink, EventTagLink } from './types';

const SHOWN = 2;
const chip = 'inline-flex h-6 shrink-0 items-center gap-1 rounded-full border border-border bg-background px-2 text-xs';
/** Clicks and keys inside the cell never open or select the row, also from the portal popover. */
const stop = (event: SyntheticEvent) => event.stopPropagation();

/**
 * The Tags cell of the asset and event tables. It has a fixed width and one line, so a row keeps
 * its height with 0 to 20 tags: two chips, then "+N". Hover, focus, click or Enter opens all tags.
 */
function TagCell({ items, subject, className }: { items: ResolvedLink<AssetTagLink | EventTagLink>[]; subject: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  // Set while focus comes back to the cell after Escape, so the popover stays closed.
  const quiet = useRef(false);

  const width = cn('block w-[200px]', className);
  if (!items.length) return <span className={cn(width, 'text-muted-foreground')}>No tags</span>;

  const rest = items.length - SHOWN;
  const focusPopup = () => window.setTimeout(() => (popupRef.current?.querySelector('button') ?? popupRef.current)?.focus(), 30);

  return (
    <span className={width} onClick={stop} onDoubleClick={stop} onKeyDown={stop}>
      <Popover
        open={open}
        onOpenChange={(next, details) => {
          if (!next && details.reason === 'escape-key') {
            quiet.current = true;
            if (popupRef.current?.contains(document.activeElement)) triggerRef.current?.focus();
          }
          setOpen(next);
        }}
      >
        <PopoverTrigger
          ref={triggerRef}
          openOnHover
          delay={150}
          render={
            <button
              type="button"
              data-tag-cell={subject}
              aria-label={`${plural(items.length, 'tag')} on ${subject}: ${items.map(({ tag }) => (tag.status === 'Inactive' ? `${tag.name} inactive` : tag.name)).join(', ')}. Show all.`}
              className="flex h-7 w-full min-w-0 cursor-pointer items-center gap-1 overflow-hidden rounded-md text-left outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary"
            />
          }
          onFocus={(event) => {
            if (!quiet.current && event.currentTarget.matches(':focus-visible')) setOpen(true);
          }}
          onBlur={(event) => {
            quiet.current = false;
            if (!popupRef.current?.contains(event.relatedTarget as Node | null)) setOpen(false);
          }}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' && event.key !== ' ') return;
            event.preventDefault();
            setOpen(true);
            focusPopup();
          }}
        >
          {items.slice(0, SHOWN).map(({ link, tag }) => (
            <span key={tag.id} data-cell-chip className={cn(chip, 'max-w-[76px] min-w-0 shrink', tag.status === 'Inactive' ? 'bg-muted text-muted-foreground' : 'text-foreground')}>
              {link.source === 'Device detected' && (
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
            </span>
          ))}
          {rest > 0 && <span className={cn(chip, 'font-mono tabular-nums text-muted-foreground')}>+{rest}</span>}
        </PopoverTrigger>
        <PopoverContent ref={popupRef} align="start" initialFocus={false} finalFocus={false} className="w-80 border border-border text-xs">
          <p className="font-semibold text-foreground">{plural(items.length, 'tag')}</p>
          <ul aria-label={`All tags on ${subject}`} className="flex max-h-56 flex-wrap content-start gap-1.5 overflow-y-auto">
            {items.map(({ link, tag }) => (
              <li key={tag.id} className="max-w-full">
                <TagChip tagId={tag.id} link={link} />
              </li>
            ))}
          </ul>
        </PopoverContent>
      </Popover>
    </span>
  );
}

export function AssetTagCell({ assetId }: { assetId: string }) {
  return <TagCell items={useAssetTags(assetId).items} subject={assetLabel(assetId)} />;
}

export function EventTagCell({ eventId, className }: { eventId: string; className?: string }) {
  return <TagCell items={useEventTags(eventId).items} subject={eventId} className={className} />;
}
