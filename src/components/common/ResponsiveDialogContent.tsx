import type { ReactNode, ComponentProps } from 'react';
import { DialogContent } from '@/components/ui/dialog';
import { SheetContent } from '@/components/ui/sheet';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';

/** Dialog on desktop, bottom sheet on tablet. */
export function ResponsiveDialogContent({
  children,
  finalFocus,
  className,
}: {
  children: ReactNode;
  finalFocus?: ComponentProps<typeof DialogContent>['finalFocus'];
  /** Extra classes of the desktop dialog, for example a wider max width. */
  className?: string;
}) {
  const { isTablet } = useUiMode();
  return isTablet ? (
    <SheetContent
      finalFocus={finalFocus}
      side="bottom"
      className="max-h-[90dvh] overflow-auto gap-4 p-5 text-sm [&_[data-slot=dialog-title]]:text-sm"
    >
      {children}
    </SheetContent>
  ) : (
    <DialogContent
      finalFocus={finalFocus}
      flatOverlay
      className={cn('max-h-[90dvh] overflow-auto border border-border [&_[data-slot=dialog-title]]:text-sm', className)}
    >
      {children}
    </DialogContent>
  );
}
