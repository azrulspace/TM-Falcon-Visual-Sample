import type { ReactNode, ComponentProps } from 'react';
import { DialogContent } from '@/components/ui/dialog';
import { SheetContent } from '@/components/ui/sheet';
import { useUiMode } from '@/hooks/useUiMode';

/** Dialog on desktop, bottom sheet on tablet. */
export function ResponsiveDialogContent({
  children,
  finalFocus,
}: {
  children: ReactNode;
  finalFocus?: ComponentProps<typeof DialogContent>['finalFocus'];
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
      className="max-h-[90dvh] overflow-auto border border-border [&_[data-slot=dialog-title]]:text-sm"
    >
      {children}
    </DialogContent>
  );
}
