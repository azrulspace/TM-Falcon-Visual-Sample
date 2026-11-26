import React from 'react';
import { Info } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface InlineNoteProps {
  children: React.ReactNode;
  title?: string;
  variant?: 'info' | 'neutral';
  compact?: boolean;
  className?: string;
  'data-testid'?: string;
}

/**
 * Shared inline note component used across Event Detail cards
 * (Detection policy callout and Risk assessment disclaimer footer).
 */
export const InlineNote: React.FC<InlineNoteProps> = ({
  children,
  title,
  variant = 'neutral',
  compact = false,
  className,
  'data-testid': testId,
}) => {
  const isInfo = variant === 'info';

  return (
    <div
      data-testid={testId}
      className={cn(
        'flex items-start gap-2 rounded-lg border text-xs font-sans',
        compact ? 'px-3 py-2 items-center' : 'p-3 gap-2.5',
        isInfo
          ? 'bg-blue-500/10 border-blue-500/20 text-foreground'
          : 'bg-muted border-border text-muted-foreground',
        className
      )}
    >
      <Info
        className={cn(
          'size-4 shrink-0 stroke-[1.5]',
          !compact && 'mt-0.5',
          isInfo ? 'text-blue-500 dark:text-blue-400' : 'text-muted-foreground'
        )}
      />
      {title ? (
        <div className="flex flex-col gap-0.5 min-w-0">
          <span
            className={cn(
              'font-semibold text-xs',
              isInfo ? 'text-blue-600 dark:text-blue-400' : 'text-foreground'
            )}
          >
            {title}
          </span>
          <span className="text-xs text-muted-foreground">{children}</span>
        </div>
      ) : (
        <span className="text-xs leading-4">{children}</span>
      )}
    </div>
  );
};
