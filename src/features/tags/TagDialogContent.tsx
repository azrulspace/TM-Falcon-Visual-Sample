import type { ReactNode } from 'react';
import { DialogContent } from '@/components/ui/dialog';
import { SheetContent } from '@/components/ui/sheet';
import { useUiMode } from '@/hooks/useUiMode';

export function TagDialogContent({ children }: { children: ReactNode }) {
  const { isTablet } = useUiMode();
  return isTablet ? (
    <SheetContent
      side="bottom"
      className="max-h-[90dvh] overflow-auto gap-4 p-5 text-sm [&_[data-slot=dialog-title]]:text-sm"
    >
      {children}
    </SheetContent>
  ) : (
    <DialogContent
      flatOverlay
      className="max-h-[90dvh] overflow-auto border border-border [&_[data-slot=dialog-title]]:text-sm"
    >
      {children}
    </DialogContent>
  );
}
