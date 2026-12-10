import type { LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';

/** A page or row action of a threat page. When it is not allowed it stays visible and says why. */
export function ActionButton({ label, icon: Icon, onClick, disabledReason, variant = 'default', ariaLabel }: { label: string; icon?: LucideIcon; onClick: () => void; disabledReason?: string; variant?: 'default' | 'outline'; ariaLabel?: string }) {
  const { isTablet } = useUiMode();
  const button = (
    <Button
      size="sm"
      variant={variant}
      disabled={Boolean(disabledReason)}
      aria-label={ariaLabel}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
      className={cn('gap-1.5', variant === 'default' && 'font-semibold', isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs')}
    >
      {Icon && <Icon className={isTablet ? 'size-4' : 'size-3.5'} />}
      {label}
    </Button>
  );
  if (!disabledReason) return button;
  return (
    <Tooltip>
      <TooltipTrigger render={<span className="inline-flex">{button}</span>} />
      <TooltipContent className="max-w-60 text-xs">{disabledReason}</TooltipContent>
    </Tooltip>
  );
}
