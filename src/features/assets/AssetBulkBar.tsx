import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';
import { formatNumber } from './rules';

/** Selection bar of the asset list, in the form of the pole list bar. */
export function AssetBulkBar({
  selected,
  total,
  onSelectAll,
  onAddTag,
  onRemoveTag,
  onClear,
}: {
  selected: number;
  total: number;
  onSelectAll: () => void;
  onAddTag: () => void;
  onRemoveTag: () => void;
  onClear: () => void;
}) {
  const { isTablet } = useUiMode();
  if (!selected) return null;
  const button = isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs';
  return (
    <div
      role="region"
      aria-label="Bulk actions toolbar"
      className={cn('fixed left-1/2 z-40 w-max max-w-[96vw] -translate-x-1/2 animate-in fade-in slide-in-from-bottom-4 duration-200', isTablet ? 'bottom-8' : 'bottom-6')}
    >
      <div className={cn('flex flex-wrap items-center justify-center gap-3 rounded-full border border-border bg-card text-card-foreground shadow-xs', isTablet ? 'px-5 py-3' : 'px-4 py-2.5')}>
        <span role="status" className="text-xs font-semibold tabular-nums">
          {formatNumber(selected)} selected
        </span>
        {selected < total && (
          <button type="button" onClick={onSelectAll} className="rounded text-xs font-medium text-link outline-none hover:underline focus-visible:ring-1 focus-visible:ring-primary">
            Select all {formatNumber(total)} matching this filter
          </button>
        )}
        <Button variant="outline" size="sm" className={button} onClick={onAddTag}>
          Add tag
        </Button>
        <Button variant="outline" size="sm" className={button} onClick={onRemoveTag}>
          Remove tag
        </Button>
        <Button variant="ghost" size="sm" className={cn('gap-1.5', button)} onClick={onClear}>
          <X className="size-3.5" />
          Clear
        </Button>
      </div>
    </div>
  );
}
