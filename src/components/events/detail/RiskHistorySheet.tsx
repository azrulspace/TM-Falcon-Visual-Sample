import React, { useMemo, useState, useEffect } from 'react';
import {
  History,
  Sparkles,
  Pencil,
  RotateCcw,
  ChevronRight,
  ChevronDown,
  AlertTriangle,
  RefreshCw,
  Tag as TagIcon,
} from 'lucide-react';
import { useTagAudit, useTagState } from '@/features/tags/hooks';
import { describeAudit } from '@/features/tags/rules';
import { tagsPreview } from '@/features/tags/store';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
} from '@/components/ui/sheet';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { PriorityBadge } from '@/components/common/PriorityBadge';
import { RiskProbabilityBar } from '@/components/events/detail/RiskProbabilityBar';
import { formatEventDate, formatRelativeTime, parseDate } from '@/lib/dateTime';
import { formatConfidencePct } from '@/lib/riskAssessment';
import { cn } from '@/lib/utils';
import { useUiMode } from '@/hooks/useUiMode';
import type { RiskHistoryEntry } from '@/types/eventDetail';

export type HistoryFilterKey = 'all' | 'adjustments' | 'ai' | 'tags';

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
  history: RiskHistoryEntry[];
  currentEntryId: string | null;
  isCurrentlyAdjusted?: boolean;
  canRestore?: boolean;
  onRequestRestore?: () => void;
  isPreviewMode?: boolean;
  status?: 'normal' | 'loading' | 'empty' | 'error';
  onRetryLoad?: () => void;
  returnFocusRef?: React.RefObject<HTMLButtonElement | null>;
  /** The event whose tag changes belong to this history. */
  tagEventId?: string;
  /** Filter chosen each time the panel opens. */
  initialFilter?: HistoryFilterKey;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatDayGroupLabel(iso: string): string {
  const d = parseDate(iso);
  if (!d) return 'Unknown date';
  return d.toLocaleDateString('en-MY', {
    timeZone: 'Asia/Kuala_Lumpur',
    weekday: 'long',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export const RiskHistorySheet: React.FC<RiskHistorySheetProps> = ({
  open,
  onOpenChange,
  eventId,
  history,
  currentEntryId,
  isCurrentlyAdjusted = false,
  canRestore = false,
  onRequestRestore,
  isPreviewMode = false,
  status = 'normal',
  onRetryLoad,
  returnFocusRef,
  tagEventId,
  initialFilter = 'all',
}) => {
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
  const [expandedSummaries, setExpandedSummaries] = useState<Record<string, boolean>>({});
  const [expandedDiffs, setExpandedDiffs] = useState<Record<string, boolean>>({});

  // Return focus cleanly to the trigger button when the sheet closes
  const wasOpenRef = React.useRef(false);
  useEffect(() => {
    if (wasOpenRef.current && !open) {
      setTimeout(() => returnFocusRef?.current?.focus(), 30);
    }
    wasOpenRef.current = open;
  }, [open, returnFocusRef]);

  const effectiveEntries = status === 'empty' ? [] : history;
  const hasTags = tagItems.length > 0;
  const showFilters = status === 'normal' && (hasTags || effectiveEntries.length > 3);

  const filteredEntries = useMemo<Array<RiskHistoryEntry | TagHistoryItem>>(() => {
    if (status === 'normal' && filter === 'tags') return tagItems;
    if (filter === 'adjustments') {
      return effectiveEntries.filter(
        (e) => e.kind === 'user_adjusted' || e.kind === 'restored_ai'
      );
    }
    if (filter === 'ai') {
      return effectiveEntries.filter(
        (e) => e.kind === 'ai_generated' || e.kind === 'ai_reassessed'
      );
    }
    if (status !== 'normal' || !tagItems.length) return effectiveEntries;
    // Newest first, whichever kind of change it is.
    return [...effectiveEntries, ...tagItems].sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp));
  }, [effectiveEntries, tagItems, filter, status]);

  // Group by day when there are more than 5 entries (Section 6)
  const shouldGroupByDay = filteredEntries.length > 5;

  const groupedByDay = useMemo(() => {
    if (!shouldGroupByDay) {
      return [{ dayLabel: null as string | null, entries: filteredEntries }];
    }
    const groups: Array<{ dayLabel: string | null; entries: typeof filteredEntries }> = [];
    const map = new Map<string, typeof filteredEntries>();
    for (const entry of filteredEntries) {
      const label = formatDayGroupLabel(entry.timestamp);
      if (!map.has(label)) {
        map.set(label, []);
        groups.push({ dayLabel: label, entries: map.get(label)! });
      }
      map.get(label)!.push(entry);
    }
    return groups;
  }, [filteredEntries, shouldGroupByDay]);

  const toggleSummary = (id: string) => {
    setExpandedSummaries((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleDiff = (id: string) => {
    setExpandedDiffs((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={isPortrait ? 'bottom' : 'right'}
        data-testid="risk-history-sheet"
        className={
          isPortrait
            ? 'rounded-t-xl max-h-[85vh] bg-card border-border flex flex-col p-0'
            : 'sm:max-w-[440px] w-full bg-card border-border flex flex-col p-0'
        }
      >
        {/* Header */}
        <SheetHeader className="p-4 border-b border-border text-left space-y-1.5">
          <div className="flex items-center gap-2 pr-8">
            <History className="size-4 text-primary shrink-0 stroke-[1.5]" />
            <SheetTitle className="text-sm font-semibold text-foreground">
              {hasTags ? 'Event history' : 'Risk assessment history'}
            </SheetTitle>
            {isPreviewMode && (
              <span className="h-5 px-1.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/30 text-[11px] font-medium inline-flex items-center">
                Preview data
              </span>
            )}
          </div>
          <SheetDescription className="text-xs text-muted-foreground">
            Audit trail for {eventId}, newest first
          </SheetDescription>

          {/* Filter Chips (shown when > 3 entries) */}
          {showFilters && (
            <div
              role="group"
              aria-label="Filter history entries"
              data-testid="risk-history-filters"
              className="flex items-center gap-1.5 pt-2"
            >
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'adjustments', label: 'Adjustments' },
                  { id: 'ai', label: 'AI' },
                  ...(hasTags ? [{ id: 'tags', label: 'Tags' } as const] : []),
                ] as const
              ).map((tab) => {
                const active = filter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilter(tab.id)}
                    aria-pressed={active}
                    data-testid={`risk-history-filter-${tab.id}`}
                    className={cn(
                      'h-7 px-2.5 rounded-md border text-xs font-medium cursor-pointer transition-colors',
                      active
                        ? 'border-primary bg-primary/10 text-foreground font-semibold'
                        : 'border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground'
                    )}
                  >
                    {tab.id === 'tags' && <TagIcon className="mr-1 inline size-3 stroke-[1.5]" aria-hidden="true" />}
                    {tab.label}
                  </button>
                );
              })}
            </div>
          )}
        </SheetHeader>

        {/* Scrollable Timeline Body */}
        <div className="flex-1 overflow-y-auto p-4 text-xs font-sans">
          {status === 'loading' ? (
            <div data-testid="risk-history-loading" className="space-y-4">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="p-3.5 rounded-lg border border-border bg-muted flex flex-col gap-2.5"
                >
                  <div className="flex justify-between">
                    <Skeleton className="h-5 w-28 rounded-md" />
                    <Skeleton className="h-4 w-24 rounded-md" />
                  </div>
                  <Skeleton className="h-5 w-16 rounded-md" />
                  <Skeleton className="h-4 w-full rounded-md" />
                  <Skeleton className="h-4 w-3/4 rounded-md" />
                </div>
              ))}
            </div>
          ) : status === 'error' ? (
            <div
              role="alert"
              data-testid="risk-history-error"
              className="p-4 rounded-lg bg-red-500/10 border border-red-500/30 flex flex-col gap-3"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="size-4 text-red-500 shrink-0 mt-0.5 stroke-[1.5]" />
                <div className="flex flex-col gap-0.5">
                  <span className="font-semibold text-foreground text-xs">
                    Could not load risk history
                  </span>
                  <span className="text-xs text-muted-foreground">
                    The audit history service did not respond. Try loading again.
                  </span>
                </div>
              </div>
              {onRetryLoad && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onRetryLoad}
                  data-testid="risk-history-retry-btn"
                  className="h-8 px-3 text-xs gap-1.5 border-border bg-card hover:bg-muted text-foreground cursor-pointer self-start"
                >
                  <RefreshCw className="size-3.5 stroke-[1.5]" />
                  <span>Retry</span>
                </Button>
              )}
            </div>
          ) : filteredEntries.length === 0 ? (
            <div
              data-testid="risk-history-empty"
              className="py-10 text-center flex flex-col items-center gap-2 text-muted-foreground"
            >
              <History className="size-5 text-muted-foreground stroke-[1.5]" />
              <p className="text-xs">No history yet</p>
            </div>
          ) : (
            <div className="space-y-5">
              {groupedByDay.map((group) => (
                <div key={group.dayLabel || 'all'} className="space-y-3">
                  {group.dayLabel && (
                    <div
                      data-testid="risk-history-day-group"
                      className="sticky top-0 z-10 py-1 bg-card flex items-center gap-2"
                    >
                      <span className="text-xs font-semibold text-muted-foreground">
                        {group.dayLabel}
                      </span>
                      <div className="flex-1 h-px bg-border" />
                    </div>
                  )}

                  {/* Semantic Ordered List matching Cases Activity vertical timeline */}
                  <ol className="relative pl-6 space-y-4 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-border">
                    {group.entries.map((entry) => {
                      if (entry.kind === 'tag') {
                        return (
                          <li key={entry.id} data-testid="risk-history-entry-tag" className="relative">
                            <div aria-hidden="true" className="absolute -left-6 top-1 size-5 rounded-full border border-border flex items-center justify-center bg-card text-muted-foreground">
                              <TagIcon className="size-3 stroke-[1.5]" />
                            </div>
                            <div className="p-3.5 rounded-lg border border-border bg-muted flex flex-col gap-1">
                              <p className="text-xs font-semibold text-foreground">{entry.text}</p>
                              <p className="text-xs text-muted-foreground tabular-nums">
                                {entry.actor}, {formatEventDate(entry.timestamp)} MYT
                              </p>
                            </div>
                          </li>
                        );
                      }
                      const isCurrent = entry.id === currentEntryId;
                      const isAiEntry =
                        entry.kind === 'ai_generated' || entry.kind === 'ai_reassessed';
                      const confText = formatConfidencePct(entry.confidence);
                      const relativeText = formatRelativeTime(entry.timestamp);
                      const isSummaryLong = (entry.summaryOrNote || '').length > 150;
                      const isSummaryOpen = Boolean(expandedSummaries[entry.id]);
                      const isDiffOpen = Boolean(expandedDiffs[entry.id]);

                      return (
                        <li
                          key={entry.id}
                          data-testid={`risk-history-entry-${entry.kind}`}
                          data-current={isCurrent ? 'true' : 'false'}
                          className="relative"
                        >
                          {/* Timeline Node */}
                          <div
                            aria-hidden="true"
                            className={cn(
                              'absolute -left-6 top-1 size-5 rounded-full border flex items-center justify-center bg-card',
                              isCurrent
                                ? 'border-primary text-primary'
                                : 'border-border text-muted-foreground'
                            )}
                          >
                            {isAiEntry ? (
                              <Sparkles className="size-3 stroke-[1.5]" />
                            ) : entry.kind === 'restored_ai' ? (
                              <RotateCcw className="size-3 stroke-[1.5]" />
                            ) : (
                              <Pencil className="size-3 stroke-[1.5]" />
                            )}
                          </div>

                          {/* Entry Card */}
                          <div className="p-3.5 rounded-lg border border-border bg-muted flex flex-col gap-2.5">
                            {/* Title Row + Time MYT & Relative */}
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                {!isAiEntry && (
                                  <Avatar className="size-5 border border-border shrink-0">
                                    <AvatarFallback className="text-[10px] bg-card text-foreground">
                                      {getInitials(entry.actor)}
                                    </AvatarFallback>
                                  </Avatar>
                                )}

                                <h3 className="text-xs font-semibold text-foreground leading-4">
                                  {entry.kind === 'ai_generated'
                                    ? 'AI generated'
                                    : entry.kind === 'ai_reassessed'
                                    ? 'AI reassessed'
                                    : entry.kind === 'restored_ai'
                                    ? `AI assessment restored by ${entry.actor}`
                                    : entry.previousLevel === null
                                    ? `Added by ${entry.actor}`
                                    : `Adjusted by ${entry.actor}`}
                                </h3>

                                {isAiEntry && (
                                  <span className="h-5 px-1.5 rounded bg-card border border-border text-[11px] font-medium text-muted-foreground inline-flex items-center">
                                    AI
                                  </span>
                                )}

                                {isCurrent && (
                                  <span
                                    data-testid="risk-history-current-chip"
                                    aria-label="Current assessment in effect"
                                    className="h-5 px-1.5 rounded bg-primary/10 text-primary border border-primary/30 text-[11px] font-semibold inline-flex items-center"
                                  >
                                    Current
                                  </span>
                                )}

                                {entry.isPreview && (
                                  <span className="h-5 px-1.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/30 text-[11px] font-medium inline-flex items-center">
                                    Preview data
                                  </span>
                                )}
                              </div>

                              <div className="flex flex-col items-end shrink-0 text-right tabular-nums">
                                <span className="text-xs text-foreground">
                                  {formatEventDate(entry.timestamp)} MYT
                                </span>
                                {relativeText && relativeText !== '—' && (
                                  <span className="text-[11px] text-muted-foreground">
                                    {relativeText}
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* BODY BY ENTRY TYPE */}
                            {isAiEntry && (
                              <div className="flex flex-col gap-2.5">
                                {entry.kind === 'ai_reassessed' && (
                                  <div
                                    data-testid="risk-history-reassessed-status"
                                    className="text-xs font-medium text-muted-foreground"
                                  >
                                    {entry.applied === false
                                      ? 'Not applied because the assessment was adjusted'
                                      : 'Applied'}
                                  </div>
                                )}

                                <div className="flex flex-wrap items-center gap-2">
                                  <PriorityBadge priority={entry.riskLevel} size="sm" />
                                  {confText && (
                                    <span className="text-xs text-muted-foreground tabular-nums">
                                      Confidence {confText}
                                    </span>
                                  )}
                                </div>

                                {entry.summaryOrNote && (
                                  <div className="flex flex-col gap-1">
                                    <p
                                      className={cn(
                                        'text-xs text-foreground leading-5',
                                        !isSummaryOpen && isSummaryLong && 'line-clamp-3'
                                      )}
                                    >
                                      {entry.summaryOrNote}
                                    </p>
                                    {isSummaryLong && (
                                      <button
                                        type="button"
                                        onClick={() => toggleSummary(entry.id)}
                                        className="text-xs font-medium text-primary hover:underline self-start cursor-pointer"
                                      >
                                        {isSummaryOpen ? 'Show less' : 'Show more'}
                                      </button>
                                    )}
                                  </div>
                                )}

                                {entry.probabilities && (
                                  <RiskProbabilityBar
                                    probabilities={entry.probabilities}
                                    chosenLevel={entry.riskLevel}
                                    compact={true}
                                    showLabel={false}
                                  />
                                )}

                                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border">
                                  <span className="text-xs text-muted-foreground">
                                    Model:{' '}
                                    <span className="font-mono text-foreground break-all">
                                      {entry.model || '—'}
                                    </span>
                                  </span>

                                  {/* Inline Restore ghost button on original AI entry ONLY when currently adjusted */}
                                  {entry.kind === 'ai_generated' &&
                                    isCurrentlyAdjusted &&
                                    canRestore &&
                                    onRequestRestore && (
                                      <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => {
                                          onOpenChange(false);
                                          onRequestRestore();
                                        }}
                                        data-testid="risk-history-restore-btn"
                                        className="h-7 px-2 text-xs text-primary hover:bg-card cursor-pointer"
                                      >
                                        Restore
                                      </Button>
                                    )}
                                </div>
                              </div>
                            )}

                            {entry.kind === 'user_adjusted' && (
                              <div className="flex flex-col gap-2.5">
                                {/* Risk level row with chevron between old and new badges */}
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs text-muted-foreground">Risk level</span>
                                  <div className="flex items-center gap-1.5">
                                    {entry.previousLevel &&
                                    entry.previousLevel !== entry.riskLevel ? (
                                      <>
                                        <PriorityBadge priority={entry.previousLevel} size="sm" />
                                        <ChevronRight className="size-3.5 text-muted-foreground stroke-[1.5]" />
                                        <PriorityBadge priority={entry.riskLevel} size="sm" />
                                      </>
                                    ) : (
                                      <PriorityBadge priority={entry.riskLevel} size="sm" />
                                    )}
                                  </div>
                                </div>

                                {/* Note row (2 lines + Show changes revealing Before & After) */}
                                <div className="flex flex-col gap-1.5 pt-2 border-t border-border">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-xs text-muted-foreground">Note</span>
                                    {entry.previousNote &&
                                      entry.previousNote.trim() !==
                                        entry.summaryOrNote.trim() && (
                                        <button
                                          type="button"
                                          onClick={() => toggleDiff(entry.id)}
                                          data-testid={`risk-history-show-changes-${entry.id}`}
                                          className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline cursor-pointer"
                                        >
                                          <span>{isDiffOpen ? 'Hide changes' : 'Show changes'}</span>
                                          <ChevronDown
                                            className={cn(
                                              'size-3 transition-transform stroke-[1.5]',
                                              isDiffOpen && 'rotate-180'
                                            )}
                                          />
                                        </button>
                                      )}
                                  </div>

                                  {!isDiffOpen ? (
                                    <p className="text-xs text-foreground leading-5 line-clamp-2">
                                      {entry.summaryOrNote}
                                    </p>
                                  ) : (
                                    <div className="p-2.5 rounded-md bg-card border border-border flex flex-col gap-2">
                                      <div className="flex flex-col gap-0.5">
                                        <span className="text-xs font-medium text-muted-foreground">
                                          Before
                                        </span>
                                        <p className="text-xs text-muted-foreground leading-5">
                                          {entry.previousNote}
                                        </p>
                                      </div>
                                      <div className="flex flex-col gap-0.5 pt-1.5 border-t border-border">
                                        <span className="text-xs font-medium text-muted-foreground">
                                          After
                                        </span>
                                        <p className="text-xs text-foreground leading-5">
                                          {entry.summaryOrNote}
                                        </p>
                                      </div>
                                    </div>
                                  )}
                                </div>

                                {/* Reason row */}
                                {entry.reason && (
                                  <div className="flex flex-col gap-0.5 pt-2 border-t border-border">
                                    <span className="text-xs text-muted-foreground">Reason</span>
                                    <p className="text-xs text-foreground leading-5">
                                      {entry.reason}
                                    </p>
                                  </div>
                                )}
                              </div>
                            )}

                            {entry.kind === 'restored_ai' && (
                              <div className="flex flex-col gap-2">
                                <div className="flex items-center gap-1.5">
                                  {entry.previousLevel && (
                                    <>
                                      <PriorityBadge priority={entry.previousLevel} size="sm" />
                                      <ChevronRight className="size-3.5 text-muted-foreground stroke-[1.5]" />
                                    </>
                                  )}
                                  <PriorityBadge priority={entry.riskLevel} size="sm" />
                                </div>
                                {entry.reason && (
                                  <p className="text-xs text-muted-foreground leading-5">
                                    {entry.reason}
                                  </p>
                                )}
                              </div>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer Note (exact wording from Section 6) */}
        <SheetFooter className="px-4 py-3 border-t border-border bg-card">
          <p className="text-xs text-muted-foreground">
            History is kept and cannot be edited.
          </p>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
};
