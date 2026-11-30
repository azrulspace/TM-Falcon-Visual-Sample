import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useAssetTags } from '../hooks';
import { assetLabel } from '../rules';
import { TagChip } from '../TagChip';

/** A few tag chips and a "+N" popover (opens on hover or focus), for dense rows and headers. */
export function AssetTagSummary({ asset, max = 2, emptyLabel = 'No tags' }: { asset: string; max?: number; emptyLabel?: string | null }) {
  const { items } = useAssetTags(asset);
  if (!items.length && !emptyLabel) return null;
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap" onClick={(event) => event.stopPropagation()} onKeyDown={(event) => event.stopPropagation()}>
      {items.length === 0 && <span className="text-muted-foreground">{emptyLabel}</span>}
      {items.slice(0, max).map(({ link, tag }) => (
        <TagChip key={tag.id} tagId={tag.id} link={link} className="max-w-24" />
      ))}
      {items.length > max && (
        <Popover>
          <PopoverTrigger
            openOnHover
            render={
              <button
                type="button"
                aria-label={`Show all ${items.length} tags on ${assetLabel(asset)}`}
                className="inline-flex h-6 items-center rounded-full border border-border bg-background px-2 font-mono text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-1 focus-visible:ring-primary"
              />
            }
          >
            +{items.length - max}
          </PopoverTrigger>
          <PopoverContent className="w-72 border border-border">
            <p className="text-xs font-semibold text-foreground">All tags on {assetLabel(asset)}</p>
            <ul className="flex flex-wrap gap-1.5">
              {items.map(({ link, tag }) => (
                <li key={tag.id}>
                  <TagChip tagId={tag.id} link={link} />
                </li>
              ))}
            </ul>
          </PopoverContent>
        </Popover>
      )}
    </span>
  );
}
