import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { assetLinksOf, getTagById } from './rules';
import type { TagsDocument } from './types';

/** Up to two tag chips and a "+N" popover, for dense list rows. */
export function PoleTagSummary({ state, asset }: { state: TagsDocument; asset: string }) {
  const names = assetLinksOf(state, asset).flatMap((link) => {
    const tag = getTagById(state, link.tagId);
    return tag ? [tag.name] : [];
  });
  return (
    <span className="inline-flex flex-wrap items-center gap-1" onClick={(e) => e.stopPropagation()}>
      {names.length === 0 && <span className="text-muted-foreground">No tags</span>}
      {names.slice(0, 2).map((name) => (
        <Badge variant="outline" key={name}>
          {name}
        </Badge>
      ))}
      {names.length > 2 && (
        <Popover>
          <PopoverTrigger render={<Button size="sm" variant="outline" aria-label="Show all tags" />}>+{names.length - 2}</PopoverTrigger>
          <PopoverContent>{names.join(', ')}</PopoverContent>
        </Popover>
      )}
    </span>
  );
}
