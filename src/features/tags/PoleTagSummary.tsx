import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import type { TagState } from './model';

export function PoleTagSummary({
  state,
  asset,
}: {
  state: TagState;
  asset: string;
}) {
  const names = (state.assignments[asset] || []).flatMap((item) => {
    const tag = state.tags.find((t) => t.id === item.tagId);
    return tag ? [tag.name] : [];
  });
  return (
    <span
      className="inline-flex flex-wrap items-center gap-1"
      onClick={(e) => e.stopPropagation()}
    >
      {names.length === 0 && (
        <span className="text-muted-foreground">No tags</span>
      )}
      {names.slice(0, 2).map((name) => (
        <Badge variant="outline" key={name}>
          {name}
        </Badge>
      ))}
      {names.length > 2 && (
        <Popover>
          <PopoverTrigger
            render={
              <Button size="sm" variant="outline" aria-label="Show all tags" />
            }
          >
            +{names.length - 2}
          </PopoverTrigger>
          <PopoverContent>{names.join(', ')}</PopoverContent>
        </Popover>
      )}
    </span>
  );
}
