import React, { useEffect, useMemo, useState } from 'react';
import { ChevronRight, History, Sparkles, ShieldCheck, Tag as TagIcon } from 'lucide-react';
import { useTagAudit, useTagState } from '@/features/tags/hooks';
import { describeAudit } from '@/features/tags/rules';
import { tagsPreview } from '@/features/tags/store';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { PriorityBadge } from '@/components/common/PriorityBadge';
import { RiskProbabilityBar } from '@/components/events/detail/RiskProbabilityBar';
import { formatEventDate, parseDate } from '@/lib/dateTime';
import { formatConfidencePct } from '@/lib/riskAssessment';
import { cn } from '@/lib/utils';
import { useUiMode } from '@/hooks/useUiMode';
import type { RiskHistoryEntry } from '@/types/eventDetail';

export type HistoryFilterKey = 'all' | 'risk' | 'tags';

/** A tag change of this event, placed on the same timeline as the risk entries. */
interface TagHistoryItem {
  id: string;
  kind: 'tag';
  timestamp: string;
  actor: string;
  text: string;
}

export interface RiskHistorySheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  eventId: string;
  /** The AI assessment and the level set at acknowledge (TFV 342). */
  history: RiskHistoryEntry[];
  returnFocusRef?: React.RefObject<HTMLButtonElement | null>;
  /** The event whose tag changes belong to this history. */
  tagEventId?: string;
  /** Filter chosen each time the panel opens. */
  initialFilter?: HistoryFilterKey;
}

function formatDayGroupLabel(iso: string): string {
  const d = parseDate(iso);
  if (!d) return 'Unknown date';
  return d.toLocaleDateString('en-MY', { timeZone: 'Asia/Kuala_Lumpur', weekday: 'long', year: 'numeric', month: 'short', day: 'numeric' });
}

/**
 * Event history (TFV 333 FR 10, TFV 342 FR 9): the AI assessment, the risk level set at acknowledge
 * with who, when and why, and every tag addition or removal, newest first.
 */
export const RiskHistorySheet: React.FC<RiskHistorySheetProps> = ({ open, onOpenChange, eventId, history, returnFocusRef, tagEventId, initialFilter = 'all' }) => {
  const { isTablet, orientation } = useUiMode();
  const isPortrait = isTablet && orientation === 'portrait';
  const [filter, setFilter] = useState<HistoryFilterKey>(initialFilter);
  const [shownOpen, setShownOpen] = useState(open);
  if (open !== shownOpen) {
    setShownOpen(open);
    if (open) setFilter(initialFilter);
  }
  const tagDoc = useTagState();
  const tagAudit = useTagAudit({ eventId: tagEventId ?? 'none' });
  const tagItems = useMemo<TagHistoryItem[]>(
    () => (tagsPreview ? tagAudit.map((entry) => ({ id: entry.id, kind: 'tag', timestamp: entry.at, actor: entry.actor, text: describeAudit(tagDoc, entry) })) : []),
    [tagAudit, tagDoc],
  );

  // Return focus to the trigger button when the sheet closes
  const wasOpenRef = React.useRef(false);
  useEffect(() => {
    if (wasOpenRef.current && !open) setTimeout(() => returnFocusRef?.current?.focus(), 30);
    wasOpenRef.current = open;
  }, [open, returnFocusRef]);

  const hasTags = tagItems.length > 0;
  const entries = useMemo<Array<RiskHistoryEntry | TagHistoryItem>>(() => {
    const list = filter === 'tags' ? tagItems : filter === 'risk' ? history : [...history, ...tagItems];
    return [...list].sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp));
  }, [history, tagItems, filter]);

  const groups = useMemo(() => {
    if (entries.length <= 5) return [{ dayLabel: null as string | null, entries }];
    const result: Array<{ dayLabel: string | null; entries: typeof entries }> = [];
    const byLabel = new Map<string, typeof entries>();
    for (const entry of entries) {
      const label = formatDayGroupLabel(entry.timestamp);
      if (!byLabel.has(label)) {
        byLabel.set(label, []);
        result.push({ dayLabel: label, entries: byLabel.get(label)! });
      }
      byLabel.get(label)!.push(entry);
    }
    return result;
  }, [entries]);

  const filters: Array<{ id: HistoryFilterKey; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'risk', label: 'Risk' },
    ...(hasTags ? [{ id: 'tags' as const, label: 'Tags' }] : []),
  ];

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={isPortrait ? 'bottom' : 'right'}
        data-testid="risk-history-sheet"
        className={isPortrait ? 'rounded-t-xl max-h-[85vh] bg-card border-border flex flex-col p-0' : 'sm:max-w-[440px] w-full bg-card border-border flex flex-col p-0'}
      >
        <SheetHeader className="p-4 border-b border-border text-left space-y-1.5">
          <div className="flex items-center gap-2 pr-8">
            <History className="size-4 text-primary shrink-0 stroke-[1.5]" />
            <SheetTitle className="text-sm font-semibold text-foreground">Event history</SheetTitle>
          </div>
          <SheetDescription className="text-xs text-muted-foreground">Audit trail for {eventId}, newest first</SheetDescription>
          <div role="group" aria-label="Filter history entries" data-testid="risk-history-filters" className="flex items-center gap-1.5 pt-2">
            {filters.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                aria-pressed={filter === tab.id}
                data-testid={`risk-history-filter-${tab.id}`}
                className={cn(
                  'rounded-md border text-xs font-medium cursor-pointer transition-colors',
                  isTablet ? 'h-11 px-3.5' : 'h-7 px-2.5',
                  filter === tab.id ? 'border-primary bg-primary/10 text-foreground font-semibold' : 'border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground',
                )}
              >
                {tab.id === 'tags' && <TagIcon className="mr-1 inline size-3 stroke-[1.5]" aria-hidden="true" />}
                {tab.label}
              </button>
            ))}
          </div>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto p-4 text-xs font-sans">
          {entries.length === 0 ? (
            <div data-testid="risk-history-empty" className="py-10 text-center flex flex-col items-center gap-2 text-muted-foreground">
              <History className="size-5 stroke-[1.5]" />
              <p className="text-xs">No history yet</p>
            </div>
          ) : (
            <div className="space-y-5">
              {groups.map((group) => (
                <div key={group.dayLabel || 'all'} className="space-y-3">
                  {group.dayLabel && (
                    <div data-testid="risk-history-day-group" className="sticky top-0 z-10 py-1 bg-card flex items-center gap-2">
                      <span className="text-xs font-semibold text-muted-foreground">{group.dayLabel}</span>
                      <div className="flex-1 h-px bg-border" />
                    </div>
                  )}
                  <ol className="relative pl-6 space-y-4 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-border">
                    {group.entries.map((entry) => (
                      <li key={entry.id} data-testid={`risk-history-entry-${entry.kind}`} className="relative">
                        <div aria-hidden="true" className="absolute -left-6 top-1 size-5 rounded-full border border-border flex items-center justify-center bg-card text-muted-foreground">
                          {entry.kind === 'tag' ? <TagIcon className="size-3 stroke-[1.5]" /> : entry.kind === 'ai_generated' ? <Sparkles className="size-3 stroke-[1.5]" /> : <ShieldCheck className="size-3 stroke-[1.5]" />}
                        </div>
                        <div className="p-3.5 rounded-lg border border-border bg-muted flex flex-col gap-2">
                          {entry.kind === 'tag' ? (
                            <p className="text-xs font-semibold text-foreground">{entry.text}</p>
                          ) : entry.kind === 'ai_generated' ? (
                            <>
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <h3 className="text-xs font-semibold text-foreground">AI generated</h3>
                                <div className="flex items-center gap-2">
                                  {entry.riskLevel && <PriorityBadge priority={entry.riskLevel} size="sm" />}
                                  {formatConfidencePct(entry.confidence) && <span className="text-xs text-muted-foreground tabular-nums">Confidence {formatConfidencePct(entry.confidence)}</span>}
                                </div>
                              </div>
                              {entry.summaryOrNote && <p className="text-xs text-foreground leading-5 line-clamp-3">{entry.summaryOrNote}</p>}
                              {entry.probabilities && <RiskProbabilityBar probabilities={entry.probabilities} chosenLevel={entry.riskLevel} compact showLabel={false} />}
                            </>
                          ) : (
                            <>
                              <h3 className="text-xs font-semibold text-foreground">Set at acknowledge by {entry.actor}</h3>
                              <p className="text-xs text-foreground leading-5" data-testid="risk-history-line">
                                {entry.summaryOrNote}
                              </p>
                              {entry.riskLevel && (
                                <div className="flex items-center gap-1.5">
                                  {entry.previousLevel && entry.previousLevel !== entry.riskLevel && (
                                    <>
                                      <PriorityBadge priority={entry.previousLevel} size="sm" />
                                      <ChevronRight className="size-3.5 text-muted-foreground stroke-[1.5]" />
                                    </>
                                  )}
                                  <PriorityBadge priority={entry.riskLevel} size="sm" />
                                </div>
                              )}
                            </>
                          )}
                          {entry.kind !== 'ai_generated' && (
                            <p className="text-xs text-muted-foreground tabular-nums">
                              {entry.actor}, {formatEventDate(entry.timestamp)} MYT
                            </p>
                          )}
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
              ))}
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
};
