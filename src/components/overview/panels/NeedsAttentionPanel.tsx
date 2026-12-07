import React, { useState, useMemo, useEffect } from 'react';
import {
  AlertTriangle,
  FolderOpen,
  ChevronRight,
  ChevronUp,
  ArrowRight,
  CheckCircle,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatId } from '@/lib/utils';
import { useOverview } from '@/contexts/OverviewContext';
import { useEvents } from '@/contexts/EventsContext';
import { useAppContext } from '@/contexts/AppContext';
import { PriorityBadge } from '@/components/common/PriorityBadge';
import { getRoleFromAccountLabel } from '@/lib/permissions';
import { canThreat } from '@/features/threats/rules';
import {
  stagingAttentionEvents,
  stagingCases,
} from '@/data/overviewStagingFixtures';
import { formatOverviewRelativeMYT } from '@/lib/dateTime';

export interface NeedsAttentionPanelProps {
  onClose: () => void;
}

export type AttentionTab = 'events' | 'cases' | 'devices';

export const NeedsAttentionPanel: React.FC<NeedsAttentionPanelProps> = ({ onClose }) => {
  const {
    selectEntity,
    selectedEntity,
    selectedId,
    closePopup,
    summaryFilter,
    setSummaryFilter,
    bellBadgeCount,
  } = useOverview();

  // Manual events not acknowledged and without a case need attention too (TFV 358 FR 10).
  const { events: liveEvents } = useEvents();
  const { accountLabel } = useAppContext();
  const manualAttention = useMemo(() => {
    const role = getRoleFromAccountLabel(accountLabel);
    return liveEvents.filter((event) => event.origin === 'manual' && event.state === 'New' && !event.caseId && (!event.threatId || canThreat(role, event.threatId, 'events.view')));
  }, [liveEvents, accountLabel]);

  // Filter mode determination
  const isFiltered = summaryFilter !== null;

  // Active tab state
  const [activeTab, setActiveTab] = useState<AttentionTab>(() => {
    if (summaryFilter === 'events') return 'events';
    if (summaryFilter === 'cases') return 'cases';
    if (summaryFilter === 'attention') return 'devices';
    return 'events'; // Default to events in unfiltered mode
  });

  // Synchronize activeTab when summaryFilter changes
  useEffect(() => {
    if (summaryFilter === 'events') {
      setActiveTab('events');
    } else if (summaryFilter === 'cases') {
      setActiveTab('cases');
    } else if (summaryFilter === 'attention') {
      setActiveTab('devices');
    } else {
      // Unfiltered mode
      setActiveTab('events');
    }
  }, [summaryFilter]);

  // Counts from single source of truth fixtures
  const eventsCount = stagingAttentionEvents.length; // 30
  const casesCount = stagingCases.length; // 3
  const devicesCount = 0; // 0

  // Badge count displayed in header: in filtered mode it reflects that category, in unfiltered mode total bell badge (33)
  const headerBadgeCount = useMemo(() => {
    if (!isFiltered) return bellBadgeCount; // 33
    if (summaryFilter === 'events') return eventsCount; // 30
    if (summaryFilter === 'cases') return casesCount; // 3
    if (summaryFilter === 'attention') return devicesCount; // 0
    return bellBadgeCount;
  }, [isFiltered, summaryFilter, bellBadgeCount, eventsCount, casesCount, devicesCount]);

  // Subtitle in filtered mode: "N in the list, M on the map"
  const filteredSubtitle = useMemo(() => {
    if (!isFiltered) return null;
    if (summaryFilter === 'events') {
      return `${eventsCount} in the list, 1 on the map`;
    }
    if (summaryFilter === 'cases') {
      return `${casesCount} in the list, ${casesCount} on the map`;
    }
    if (summaryFilter === 'attention') {
      return `0 in the list, 0 on the map`;
    }
    return null;
  }, [isFiltered, summaryFilter, eventsCount, casesCount]);

  // Empty state copy
  const getEmptyStateText = () => {
    if (summaryFilter === 'attention') return 'No devices need attention right now.';
    if (summaryFilter === 'events') return 'No events without a case.';
    if (summaryFilter === 'cases') return 'No open cases.';
    return 'No open cases or troubled devices, and no events without a case.';
  };

  const handleClearFilter = () => {
    closePopup();
    setSummaryFilter(null);
  };

  const handleSwitchTab = (tab: AttentionTab) => {
    if (tab !== activeTab) {
      closePopup();
      setActiveTab(tab);
    }
  };

  return (
    <div
      id="needs-attention-panel"
      className="flex flex-col w-[320px] h-full max-h-full min-h-0 text-foreground select-none overflow-hidden bg-popover"
    >
      {/* 1. Header (Sticky) */}
      <div className="flex flex-col border-b border-border shrink-0 bg-card">
        <div className="flex items-center justify-between h-[42px] px-3.5">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-foreground tracking-tight">
              Needs attention
            </span>
            <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold font-mono bg-[#e33f50] text-white">
              {headerBadgeCount}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {isFiltered && (
              <button
                type="button"
                onClick={handleClearFilter}
                className="text-[11px] text-muted-foreground hover:text-foreground font-medium cursor-pointer transition-colors"
              >
                Clear filter
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-md text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
              aria-label="Collapse Needs attention panel"
              title="Collapse panel"
            >
              <ChevronUp className="size-4" />
            </button>
          </div>
        </div>

        {/* Subtitle in filtered mode */}
        {filteredSubtitle && (
          <div className="px-3.5 pb-2 text-[11px] text-muted-foreground font-normal">
            {filteredSubtitle}
          </div>
        )}
      </div>

      {/* 2. Tabs */}
      <div className="flex items-center px-3 pt-2 gap-1.5 border-b border-border shrink-0 bg-popover">
        {/* In filtered mode: show only the single tab for this filter */}
        {isFiltered ? (
          <div className="flex items-center gap-1.5 pb-2 px-2 text-xs font-semibold border-b-2 border-primary text-foreground">
            <span>
              {summaryFilter === 'events' ? 'Events' : summaryFilter === 'cases' ? 'Cases' : 'Devices'}
            </span>
            <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-primary/20 text-primary">
              {summaryFilter === 'events' ? eventsCount : summaryFilter === 'cases' ? casesCount : devicesCount}
            </span>
          </div>
        ) : (
          /* In unfiltered mode: tabs only for non-empty categories (Events 30, Cases 3) */
          <>
            {eventsCount > 0 && (
              <button
                type="button"
                onClick={() => handleSwitchTab('events')}
                className={`flex items-center gap-1.5 pb-2 px-2 text-xs font-medium border-b-2 transition-all cursor-pointer ${
                  activeTab === 'events'
                    ? 'border-primary text-foreground font-semibold'
                    : 'border-transparent text-secondary/70 hover:text-foreground'
                }`}
              >
                <span>Events</span>
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                    activeTab === 'events'
                      ? 'bg-primary/20 text-primary'
                      : 'bg-card border border-border text-secondary/80'
                  }`}
                >
                  {eventsCount}
                </span>
              </button>
            )}

            {casesCount > 0 && (
              <button
                type="button"
                onClick={() => handleSwitchTab('cases')}
                className={`flex items-center gap-1.5 pb-2 px-2 text-xs font-medium border-b-2 transition-all cursor-pointer ${
                  activeTab === 'cases'
                    ? 'border-primary text-foreground font-semibold'
                    : 'border-transparent text-secondary/70 hover:text-foreground'
                }`}
              >
                <span>Cases</span>
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                    activeTab === 'cases'
                      ? 'bg-primary/20 text-primary'
                      : 'bg-card border border-border text-secondary/80'
                  }`}
                >
                  {casesCount}
                </span>
              </button>
            )}

            {devicesCount > 0 && (
              <button
                type="button"
                onClick={() => handleSwitchTab('devices')}
                className={`flex items-center gap-1.5 pb-2 px-2 text-xs font-medium border-b-2 transition-all cursor-pointer ${
                  activeTab === 'devices'
                    ? 'border-primary text-foreground font-semibold'
                    : 'border-transparent text-secondary/70 hover:text-foreground'
                }`}
              >
                <span>Devices</span>
                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-card border border-border text-secondary/80">
                  {devicesCount}
                </span>
              </button>
            )}
          </>
        )}
      </div>

      {/* 3. Scrolling Body */}
      <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1.5 no-scrollbar bg-popover">
        {/* Category: EVENTS */}
        {activeTab === 'events' && (
          eventsCount === 0 ? (
            <div className="flex flex-col items-center justify-center p-6 text-center text-muted-foreground space-y-1.5">
              <CheckCircle className="size-6 text-emerald-500" />
              <p className="text-xs font-medium text-foreground">Nothing needs attention</p>
              <p className="text-[11px]">{getEmptyStateText()}</p>
            </div>
          ) : (
            <>
            {manualAttention.length > 0 && (
              <div className="flex flex-col gap-1.5" aria-label="Manual events">
                <p className="px-0.5 text-xs font-semibold text-muted-foreground">Manual events ({manualAttention.length})</p>
                {manualAttention.map((event) => (
                  <Link
                    key={event.id}
                    to={`/events/${event.uuid ?? event.id}`}
                    className="flex flex-col gap-1.5 rounded-lg border border-border bg-card p-2.5 transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary"
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="rounded border border-primary/40 bg-primary/10 px-1.5 text-xs font-semibold text-primary">Manual</span>
                        <span className="truncate font-mono text-xs font-bold text-foreground">{event.id}</span>
                      </span>
                      <span className="shrink-0 font-mono text-xs text-muted-foreground">{formatOverviewRelativeMYT(event.captured)}</span>
                    </span>
                    <span className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs text-muted-foreground">{event.type}</span>
                      <PriorityBadge priority={event.priority} size="sm" />
                    </span>
                  </Link>
                ))}
              </div>
            )}
            {stagingAttentionEvents.map((evt) => {
              const isSelected =
                (selectedEntity && selectedEntity.id === evt.id) ||
                (selectedId && formatId(selectedId) === evt.id);

              return (
                <div
                  key={evt.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => selectEntity('event', evt.id, { fly: true, source: 'panel' })}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') selectEntity('event', evt.id, { fly: true, source: 'panel' });
                  }}
                  className={`flex flex-col justify-between p-2.5 rounded-lg border transition-all cursor-pointer relative ${
                    isSelected
                      ? 'border-l-2 border-l-primary border-primary/50 bg-primary/10 shadow-sm'
                      : 'bg-card border border-border hover:border-border-strong'
                  }`}
                >
                  {/* Line 1: Warning icon, ID, and Relative Time */}
                  <div className="flex items-center justify-between w-full">
                    <div className="flex items-center gap-2 min-w-0">
                      <AlertTriangle className="size-3.5 shrink-0 text-sky-400" />
                      <span className="font-mono text-xs font-bold text-foreground truncate">
                        {evt.id}
                      </span>
                    </div>
                    <span className="text-[10px] font-mono text-muted-foreground shrink-0 pl-1">
                      {formatOverviewRelativeMYT(evt.capturedAt)}
                    </span>
                  </div>

                  {/* Line 2: Title (truncated), Priority badge, Chevron */}
                  <div className="flex items-center justify-between w-full pt-1.5 text-xs text-muted-foreground gap-2">
                    <span className="font-normal text-muted-foreground truncate text-[11px]">
                      {evt.title}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="h-[18px] px-1.5 rounded flex items-center justify-center text-[10px] font-medium leading-none font-sans shrink-0 bg-sky-500/10 text-sky-400 border border-sky-500/20">
                        Low priority
                      </span>
                      <ChevronRight className="size-3.5 text-muted-foreground shrink-0" />
                    </div>
                  </div>
                </div>
              );
            })}
            </>
          )
        )}

        {/* Category: CASES */}
        {activeTab === 'cases' && (
          casesCount === 0 ? (
            <div className="flex flex-col items-center justify-center p-6 text-center text-muted-foreground space-y-1.5">
              <CheckCircle className="size-6 text-emerald-500" />
              <p className="text-xs font-medium text-foreground">Nothing needs attention</p>
              <p className="text-[11px]">{getEmptyStateText()}</p>
            </div>
          ) : (
            stagingCases.map((c) => {
              const isSelected =
                (selectedEntity && selectedEntity.id === c.id) ||
                (selectedId && formatId(selectedId) === c.id);

              return (
                <div
                  key={c.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => selectEntity('case', c.id, { fly: true, source: 'panel' })}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') selectEntity('case', c.id, { fly: true, source: 'panel' });
                  }}
                  className={`flex flex-col justify-between p-2.5 rounded-lg border transition-all cursor-pointer relative ${
                    isSelected
                      ? 'border-l-2 border-l-primary border-primary/50 bg-primary/10 shadow-sm'
                      : 'bg-card border border-border hover:border-border-strong'
                  }`}
                >
                  {/* Line 1: Folder icon, ID, and Date */}
                  <div className="flex items-center justify-between w-full">
                    <div className="flex items-center gap-2 min-w-0">
                      <FolderOpen className="size-3.5 shrink-0 text-purple-400" />
                      <span className="font-mono text-xs font-bold text-foreground truncate">
                        {c.id}
                      </span>
                    </div>
                    <span className="text-[10px] font-mono text-muted-foreground shrink-0 pl-1">
                      {c.dateDisplay}
                    </span>
                  </div>

                  {/* Line 2: Source event + title, Status badge, Chevron */}
                  <div className="flex items-center justify-between w-full pt-1.5 text-xs text-muted-foreground gap-2">
                    <span className="font-normal text-muted-foreground truncate text-[11px]">
                      {c.sourceEventId} · {c.sourceEventTitle}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`h-[18px] px-1.5 rounded flex items-center justify-center text-[10px] font-medium leading-none font-sans shrink-0 ${
                          c.status === 'In progress'
                            ? 'bg-sky-500/15 text-sky-400 border border-sky-500/30'
                            : 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                        }`}
                      >
                        {c.status}
                      </span>
                      <ChevronRight className="size-3.5 text-muted-foreground shrink-0" />
                    </div>
                  </div>
                </div>
              );
            })
          )
        )}

        {/* Category: DEVICES (Empty in staging Teluk Panglima Garang) */}
        {activeTab === 'devices' && (
          <div className="flex flex-col items-center justify-center p-6 text-center text-muted-foreground space-y-1.5">
            <CheckCircle className="size-6 text-emerald-500" />
            <p className="text-xs font-medium text-foreground">Nothing needs attention</p>
            <p className="text-[11px]">{getEmptyStateText()}</p>
          </div>
        )}
      </div>

      {/* 4. Footer */}
      <div className="p-2.5 px-3.5 border-t border-border shrink-0 bg-card flex items-center justify-between">
        {activeTab === 'events' && (
          <Link
            to="/events"
            className="flex items-center justify-between w-full text-xs text-primary hover:text-sky-400 transition-colors font-medium cursor-pointer"
          >
            <span>View all events</span>
            <ArrowRight className="size-3.5" />
          </Link>
        )}
        {activeTab === 'cases' && (
          <Link
            to="/cases"
            className="flex items-center justify-between w-full text-xs text-primary hover:text-sky-400 transition-colors font-medium cursor-pointer"
          >
            <span>View all cases</span>
            <ArrowRight className="size-3.5" />
          </Link>
        )}
        {activeTab === 'devices' && (
          <Link
            to="/assets/inventory"
            className="flex items-center justify-between w-full text-xs text-primary hover:text-sky-400 transition-colors font-medium cursor-pointer"
          >
            <span>View all devices</span>
            <ArrowRight className="size-3.5" />
          </Link>
        )}
      </div>
    </div>
  );
};
