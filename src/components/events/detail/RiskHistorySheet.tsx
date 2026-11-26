import React from 'react';
import { History, Sparkles, Pencil, RotateCcw } from 'lucide-react';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet';
import { PriorityBadge } from '@/components/common/PriorityBadge';
import { formatEventDate } from '@/lib/dateTime';
import { formatConfidencePct } from '@/lib/riskAssessment';
import { useUiMode } from '@/hooks/useUiMode';
import type { RiskHistoryEntry } from '@/types/eventDetail';

export interface RiskHistorySheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  eventId: string;
  history: RiskHistoryEntry[];
  isPreviewMode?: boolean;
}

function getKindMeta(kind: RiskHistoryEntry['kind']) {
  switch (kind) {
    case 'user_adjusted':
      return {
        label: 'Adjusted by user',
        icon: Pencil,
        chipClass: 'bg-primary/10 text-primary border-primary/30',
      };
    case 'restored_ai':
      return {
        label: 'Restored AI assessment',
        icon: RotateCcw,
        chipClass: 'bg-muted text-foreground border-border',
      };
    case 'ai_reassessed':
      return {
        label: 'AI reassessed',
        icon: Sparkles,
        chipClass: 'bg-muted text-muted-foreground border-border',
      };
    case 'ai_generated':
    default:
      return {
        label: 'AI generated',
        icon: Sparkles,
        chipClass: 'bg-muted text-muted-foreground border-border',
      };
  }
}

export const RiskHistorySheet: React.FC<RiskHistorySheetProps> = ({
  open,
  onOpenChange,
  eventId,
  history,
  isPreviewMode = false,
}) => {
  const { isTablet, orientation } = useUiMode();
  const isPortrait = isTablet && orientation === 'portrait';

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={isPortrait ? 'bottom' : 'right'}
        data-testid="risk-history-sheet"
        className={
          isPortrait
            ? 'rounded-t-xl max-h-[85vh] bg-card border-border flex flex-col'
            : 'sm:max-w-[420px] bg-card border-border flex flex-col'
        }
      >
        <SheetHeader className="text-left">
          <div className="flex items-center gap-2">
            <History className="size-4 text-primary shrink-0 stroke-[1.5]" />
            <SheetTitle className="text-sm font-semibold text-foreground">
              Risk assessment history
            </SheetTitle>
          </div>
          <SheetDescription className="text-xs text-muted-foreground">
            Audit trail for {eventId} (newest first).
            {isPreviewMode ? ' Preview data stored locally.' : ''}
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3">
          {history.length === 0 ? (
            <p className="text-xs text-muted-foreground py-6 text-center">
              No risk assessment history recorded for this event.
            </p>
          ) : (
            history.map((entry) => {
              const meta = getKindMeta(entry.kind);
              const Icon = meta.icon;
              const confText = formatConfidencePct(entry.confidence);
              return (
                <div
                  key={entry.id}
                  data-testid={`risk-history-entry-${entry.kind}`}
                  className="p-3.5 rounded-lg border border-border bg-muted flex flex-col gap-2.5 text-xs font-sans"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`h-6 px-2 rounded-md border text-xs font-medium inline-flex items-center gap-1.5 ${meta.chipClass}`}
                    >
                      <Icon className="size-3 stroke-[1.5]" />
                      <span>{meta.label}</span>
                    </span>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {formatEventDate(entry.timestamp)} MYT
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {entry.previousLevel && entry.previousLevel !== entry.riskLevel ? (
                      <>
                        <PriorityBadge priority={entry.previousLevel} size="sm" />
                        <span className="text-xs text-muted-foreground">to</span>
                        <PriorityBadge priority={entry.riskLevel} size="sm" />
                      </>
                    ) : (
                      <PriorityBadge priority={entry.riskLevel} size="sm" />
                    )}
                    {confText && (
                      <span className="text-xs text-muted-foreground tabular-nums">
                        Confidence {confText}
                      </span>
                    )}
                  </div>

                  {entry.summaryOrNote && (
                    <p className="text-xs text-foreground leading-5">{entry.summaryOrNote}</p>
                  )}

                  {entry.reason && (
                    <div className="p-2.5 rounded-md bg-card border border-border flex flex-col gap-0.5">
                      <span className="text-xs text-muted-foreground">Reason</span>
                      <p className="text-xs text-foreground leading-5">{entry.reason}</p>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border text-xs text-muted-foreground">
                    <span>
                      {entry.kind === 'ai_generated' || entry.kind === 'ai_reassessed'
                        ? 'Model'
                        : 'By'}
                      :{' '}
                      <span
                        className={
                          entry.kind === 'ai_generated' || entry.kind === 'ai_reassessed'
                            ? 'font-mono text-foreground'
                            : 'font-medium text-foreground'
                        }
                      >
                        {entry.actor}
                      </span>
                    </span>
                    {entry.version !== undefined && entry.version > 0 && (
                      <span className="font-mono text-muted-foreground">v{entry.version}</span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
};
