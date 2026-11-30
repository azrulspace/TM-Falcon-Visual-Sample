import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useAssetTags } from './hooks';
import { TagChip } from './TagChip';

/** Up to two tag chips and a "+N" popover (opens on hover or focus), for dense list rows. */
export function PoleTagSummary({ asset }: { asset: string }) {
  const { items } = useAssetTags(asset);
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap" onClick={(event) => event.stopPropagation()} onKeyDown={(event) => event.stopPropagation()}>
      {items.length === 0 && <span className="text-muted-foreground">No tags</span>}
      {items.slice(0, 2).map(({ link, tag }) => (
        <TagChip key={tag.id} tagId={tag.id} link={link} className="max-w-24" />
      ))}
      {items.length > 2 && (
        <Popover>
          <PopoverTrigger
            openOnHover
            render={
              <button
                type="button"
                aria-label={`Show all ${items.length} tags on ${asset}`}
                className="inline-flex h-6 items-center rounded-full border border-border bg-background px-2 font-mono text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-1 focus-visible:ring-primary"
              />
            }
          >
            +{items.length - 2}
          </PopoverTrigger>
          <PopoverContent className="w-72 border border-border">
            <p className="text-xs font-semibold text-foreground">All tags on {asset}</p>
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
