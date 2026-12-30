import React from 'react';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet';
import { AlertTriangle, Info, Clock, ShieldCheck, Database, FileText } from 'lucide-react';
import { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider } from '@/components/ui/tooltip';

export interface HowRankingWorksSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  ruleVersion?: string;
  computedAt?: string;
  windowDays?: number;
}

export const HowRankingWorksSheet: React.FC<HowRankingWorksSheetProps> = ({
  open,
  onOpenChange,
  ruleVersion = 'v1',
  computedAt = 'Oct 27, 2026, 10:30 PM MYT',
  windowDays = 30,
}) => {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full sm:max-w-[480px] p-0 flex flex-col bg-card text-card-foreground border-l border-border z-50 overflow-y-auto"
      >
        <SheetHeader className="p-6 border-b border-border bg-muted/20">
          <div className="flex items-center gap-2">
            <div className="size-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
              <Info className="size-4.5" />
            </div>
            <div>
              <SheetTitle className="text-base font-bold text-foreground">
                How ranking works
              </SheetTitle>
              <SheetDescription className="text-xs text-muted-foreground mt-0.5">
                Why a segment stands high or low in the list.
              </SheetDescription>
            </div>
          </div>
        </SheetHeader>

        <div className="p-6 space-y-6 text-xs text-muted-foreground">
          {/* Sample Data Honest Notice (Section 4 & 5.9) */}
          <div className="p-3.5 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300 space-y-1.5">
            <div className="flex items-center gap-2 font-semibold text-xs">
              <AlertTriangle className="size-4 shrink-0 text-amber-500" />
              <span>Sample data</span>
            </div>
            <p className="text-[11px] leading-relaxed">
              This ranking uses sample incidents and rule version {ruleVersion}. The live system will use the real incident history.
            </p>
          </div>

          {/* Core Disclaimer Callout (Section 5.9 mandatory copy) */}
          <div className="p-3.5 rounded-xl border border-border bg-muted/40 text-foreground flex items-start gap-2.5">
            <ShieldCheck className="size-4 shrink-0 text-primary mt-0.5" />
            <p className="text-xs font-medium leading-normal">
              The ranking supports inspection planning. It does not prove damage.
            </p>
          </div>

          {/* Rule Meta Facts */}
          <div className="space-y-3">
            <h4 className="text-xs font-semibold text-foreground uppercase tracking-wider">
              About this ranking
            </h4>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="p-3 rounded-lg border border-border/80 bg-background flex flex-col gap-1">
                <span className="text-[10px] text-muted-foreground uppercase font-medium">Rule version</span>
                <span className="font-semibold text-foreground font-mono">Rule {ruleVersion}</span>
              </div>
              <div className="p-3 rounded-lg border border-border/80 bg-background flex flex-col gap-1">
                <span className="text-[10px] text-muted-foreground uppercase font-medium">Incidents from the last</span>
                <span className="font-semibold text-foreground">{windowDays} days</span>
              </div>
              <div className="p-3 rounded-lg border border-border/80 bg-background flex flex-col gap-1 col-span-2">
                <span className="text-[10px] text-muted-foreground uppercase font-medium">Calculated at</span>
                <div className="flex items-center gap-1.5 font-medium text-foreground">
                  <Clock className="size-3.5 text-muted-foreground" />
                  <span>{computedAt}</span>
                </div>
              </div>
              <div className="p-3 rounded-lg border border-border/80 bg-background flex flex-col gap-1 col-span-2">
                <span className="text-[10px] text-muted-foreground uppercase font-medium">Data from</span>
                <div className="flex items-center gap-1.5 font-medium text-foreground">
                  <Database className="size-3.5 text-muted-foreground" />
                  <span>FALCON sensors and AI camera events</span>
                </div>
              </div>
            </div>
          </div>

          {/* Priority Bands Definition */}
          <div className="space-y-3">
            <h4 className="text-xs font-semibold text-foreground uppercase tracking-wider">
              Priority
            </h4>
            <div className="space-y-2">
              <div className="p-3 rounded-lg border border-border bg-background space-y-1">
                <div className="flex items-center gap-2">
                  <span className="size-2 rounded-full bg-red-500" />
                  <span className="font-semibold text-foreground">High</span>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  3 or more serious incidents in 30 days, monkeys that keep coming back, or a critical sensor alert. Inspect first.
                </p>
              </div>

              <div className="p-3 rounded-lg border border-border bg-background space-y-1">
                <div className="flex items-center gap-2">
                  <span className="size-2 rounded-full bg-amber-500" />
                  <span className="font-semibold text-foreground">Medium</span>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  2 incidents, or sensor readings that stay unusual. Plan a visit.
                </p>
              </div>

              <div className="p-3 rounded-lg border border-border bg-background space-y-1">
                <div className="flex items-center gap-2">
                  <span className="size-2 rounded-full bg-blue-500" />
                  <span className="font-semibold text-foreground">Low</span>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  0 or 1 incident. The normal maintenance visit is enough.
                </p>
              </div>
            </div>
          </div>

          {/* Confidence Levels Definition */}
          <div className="space-y-3">
            <h4 className="text-xs font-semibold text-foreground uppercase tracking-wider">
              Confidence
            </h4>
            <div className="space-y-2">
              <div className="p-3 rounded-lg border border-border bg-background space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-foreground">High</span>
                  <div className="flex gap-0.5">
                    <div className="w-2.5 h-1.5 rounded-full bg-primary" />
                    <div className="w-2.5 h-1.5 rounded-full bg-primary" />
                    <div className="w-2.5 h-1.5 rounded-full bg-primary" />
                  </div>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Several sensors that are online at least 99% of the time, and video that shows the same.
                </p>
              </div>

              <div className="p-3 rounded-lg border border-border bg-background space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-foreground">Medium</span>
                  <div className="flex gap-0.5">
                    <div className="w-2.5 h-1.5 rounded-full bg-primary" />
                    <div className="w-2.5 h-1.5 rounded-full bg-primary" />
                    <div className="w-2.5 h-1.5 rounded-full bg-muted-foreground/30" />
                  </div>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Only part of the segment has sensors, or only one sensor saw it.
                </p>
              </div>

              <div className="p-3 rounded-lg border border-border bg-background space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-foreground">Low</span>
                  <div className="flex gap-0.5">
                    <div className="w-2.5 h-1.5 rounded-full bg-primary" />
                    <div className="w-2.5 h-1.5 rounded-full bg-muted-foreground/30" />
                    <div className="w-2.5 h-1.5 rounded-full bg-muted-foreground/30" />
                  </div>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Little or old sensor data. Go and look before you decide.
                </p>
              </div>
            </div>
          </div>

          {/* Rule Documentation Link */}
          <div className="pt-2 border-t border-border">
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger
                  render={
                    <button
                      type="button"
                      disabled
                      className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground opacity-60 cursor-not-allowed"
                    >
                      <FileText className="size-3.5" />
                      <span>View all rules</span>
                    </button>
                  }
                />
                <TooltipContent className="text-xs">
                  Not available yet
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
};
