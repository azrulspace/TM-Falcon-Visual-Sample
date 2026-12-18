import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ClipboardList,
  Eye,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  MoreHorizontal,
  Tags,
  Check,
  Briefcase,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Camera,
  Film,
  Activity,
  Copy,
  Radio,
  MapPin,
  ListChecks,
  Tag,
} from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { PinnedScroll, pinProps, type PinnedColumns } from '@/components/common/PinnedScroll';
import { useAppContext } from '@/contexts/AppContext';
import { getEventRowPermissions, getRoleFromAccountLabel } from '@/lib/permissions';
import { AcknowledgeDialog } from '@/features/eventRisk/AcknowledgeDialog';
import { EventRiskLevel } from '@/features/eventRisk/EventRiskLevel';
import { canAcknowledge } from '@/features/eventRisk/rules';
import { EventTagSummary } from '@/features/tags/event/EventTagSummary';
import { EventTagCell } from '@/features/tags/TagCell';
import { EventTagsDialog } from '@/features/tags/event/EventTagsCard';
import { useCan } from '@/features/tags/hooks';
import { tagsApi, tagsPreview } from '@/features/tags/store';
import { StatusBadge } from '@/components/common/StatusBadge';
import { DeviceChip } from '@/components/common/DeviceChip';
import { AssetChip } from '@/components/common/AssetChip';
import { RelativeTime } from '@/components/common/RelativeTime';
import { useEvents } from '@/contexts/EventsContext';
import { useToast } from '@/contexts/ToastContext';
import { useUiMode } from '@/hooks/useUiMode';
import { formatEventSourceLabel } from '@/lib/eventSourceLabels';
import { cn, EMPTY_VALUE, formatId } from '@/lib/utils';
import { threatById } from '@/features/threats/rules';
import type { FalconEvent } from '@/data/events';
export interface ColumnVisibility {
  event?: boolean;
  captured?: boolean;
  type?: boolean;
  tags?: boolean;
  device?: boolean;
  asset?: boolean;
  priority?: boolean;
  status?: boolean;
  case?: boolean;
  source?: boolean;
  actions?: boolean;
}

export const defaultColumnVisibility: ColumnVisibility = {
  event: true,
  captured: true,
  type: true,
  tags: true,
  device: true,
  asset: false,
  priority: true,
  status: false,
  case: true,
  source: false,
  actions: true,
};

/** The row checkbox and the Event column stay on the left, the actions stay on the right. */
const PIN_LEFT = ['select', 'event'] as const;
const PIN_RIGHT = ['actions'] as const;

export interface EventTableViewProps extends Partial<PinnedColumns> {
  events: FalconEvent[];
  selectedIds: Set<string>;
  onToggleSelect: (id: string) => void;
  onSelectAllPage: (all: boolean, pageIds: string[]) => void;
  activeEventId: string | null;
  onRowClick: (event: FalconEvent) => void;
  sortConfig: { key: string; direction: 'asc' | 'desc' };
  onSort: (key: string) => void;
  columns?: ColumnVisibility;
  density?: 'comfortable' | 'compact';
  currentPage: number;
  setCurrentPage: React.Dispatch<React.SetStateAction<number>>;
  rowsPerPage: number;
  setRowsPerPage: (r: number) => void;
  onOpenAssignDialog: (id: string) => void;
  onOpenDismissDialog: (id: string) => void;
  onOpenCreateCaseDialog: (id: string) => void;
  onOpenLightbox?: (event: FalconEvent) => void;
  /** Consolidated inbox: show the threat of each event under its activity. */
  showThreat?: boolean;
  /** Threat pages have no cases: the row menu drops Create case. */
  hideCreateCase?: boolean;
  /** Event to workflow: given on threats with a workflow page, for roles that may start one. */
  onStartWorkflow?: (id: string) => void;
}


interface SortHeaderProps {
  label: string;
  sortKey: string;
  className?: string;
  sortConfig: { key: string; direction: 'asc' | 'desc' };
  onSort: (key: string) => void;
  pinned?: ReturnType<typeof pinProps>;
}

const SortHeader: React.FC<SortHeaderProps> = ({
  label,
  sortKey,
  className,
  sortConfig,
  onSort,
  pinned,
}) => {
  const isActive = sortConfig.key === sortKey;
  return (
    <th
      {...pinned}
      aria-sort={isActive ? (sortConfig.direction === 'asc' ? 'ascending' : 'descending') : 'none'}
      onClick={() => onSort(sortKey)}
      className={cn(
        'text-left text-[11px] font-semibold text-muted-foreground uppercase tracking-wider py-2.5 px-3 select-none cursor-pointer hover:bg-muted/40 transition-colors',
        isActive && 'text-foreground font-bold',
        className
      )}
    >
      <div className="flex items-center gap-1.5">
        <span>{label}</span>
        {isActive ? (
          sortConfig.direction === 'asc' ? (
            <ArrowUp className="size-3 text-primary" />
          ) : (
            <ArrowDown className="size-3 text-primary" />
          )
        ) : (
          <ArrowUpDown className="size-3 text-muted-foreground/50 opacity-0 group-hover:opacity-100 transition-opacity" />
        )}
      </div>
    </th>
  );
};

export const EventTableView: React.FC<EventTableViewProps> = ({
  events,
  selectedIds,
  onToggleSelect,
  onSelectAllPage,
  activeEventId,
  onRowClick,
  sortConfig,
  onSort,
  columns = defaultColumnVisibility,
  density = 'comfortable',
  currentPage,
  setCurrentPage,
  rowsPerPage,
  setRowsPerPage,
  onOpenAssignDialog: _onOpenAssignDialog,
  onOpenDismissDialog: _onOpenDismissDialog,
  onOpenCreateCaseDialog,
  onOpenLightbox,
  showThreat = false,
  hideCreateCase = false,
  onStartWorkflow,
  pinLeft = PIN_LEFT,
  pinRight = PIN_RIGHT,
}) => {
  const { accountLabel } = useAppContext();
  const { canUseRowActions } = getEventRowPermissions(getRoleFromAccountLabel(accountLabel));
  const canAck = canAcknowledge(getRoleFromAccountLabel(accountLabel));
  const [ackEventId, setAckEventId] = useState<string | null>(null);
  const pins = { pinLeft, pinRight };
  const pin = (id: string) => pinProps(id, pins);
  const navigate = useNavigate();
  const { events: allEvents } = useEvents();
  const { addToast } = useToast();

  const { resolvedMode, orientation } = useUiMode();
  const isTablet = resolvedMode === 'tablet';
  const isTabletPortrait = isTablet && orientation === 'portrait';

  const handleCopyLink = (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const url = `${window.location.origin}/events/${id}`;
    navigator.clipboard.writeText(url);
    addToast('success', `Copied link to ${id}`);
  };

  const canTag = useCan('events.tag') && tagsApi.available;
  const [tagEventId, setTagEventId] = useState<string | null>(null);
  const showTagsColumn = tagsPreview && columns.tags !== false;
  // The Tags column takes the room of the separate Asset column, so that column starts on wider screens
  const assetColumnFrom = showTagsColumn
    ? { show: 'min-[1600px]:table-cell', merged: 'min-[1600px]:hidden block' }
    : { show: '2xl:table-cell', merged: '2xl:hidden block' };

  const rowHeightClass = isTablet ? 'h-16' : density === 'comfortable' ? 'h-20' : 'h-11';
  const rowButton = cn(
    'inline-flex shrink-0 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary',
    isTablet ? 'size-11' : 'size-7',
  );
  const rowIcon = isTablet ? 'size-5' : 'size-4';

  // Pagination calculation
  const totalEvents = events.length;
  const totalRows = totalEvents;
  const totalPages = Math.ceil(totalRows / rowsPerPage) || 1;
  const startIndex = (currentPage - 1) * rowsPerPage;
  const paginatedEvents = events.slice(startIndex, startIndex + rowsPerPage);

  const pageIds = paginatedEvents.map((e) => e.id);
  const isAllPageSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.has(id));
  const isSomePageSelected = pageIds.some((id) => selectedIds.has(id)) && !isAllPageSelected;

  return (
    <div className="flex flex-col rounded-xl border border-border bg-card shadow-xs overflow-hidden select-none">
      {/* Scrollable Table Container with Sticky Header (Desktop >= 1024px & Tablet Landscape) */}
      <PinnedScroll label="Events table, scrolls sideways" {...pins} className={cn("min-h-[340px] max-h-[calc(100vh-320px)] overflow-y-auto", isTabletPortrait ? "hidden" : "hidden lg:block")}>
        {/* Without the Case column (threat pages) the table is narrower and Risk gets the room for "(AI: High)". */}
        <table className={cn('pin_table w-full table-fixed text-left text-xs', columns.case && !isTablet ? 'min-w-[1472px]' : 'min-w-[1382px]')}>
          {/* Sticky Header */}
          <thead className="sticky top-0 bg-card z-20 shadow-xs">
            <tr>
              {/* Checkbox column (40px desktop, 56px tablet for 44px touch area) */}
              <th {...pin('select')} className={cn("text-center", isTablet ? "w-14 min-w-14 py-1.5 px-1" : "w-12 min-w-12 py-2.5 px-2")}>
                <div
                  className={cn("flex items-center justify-center cursor-pointer", isTablet ? "size-11" : "size-8")}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectAllPage(!isAllPageSelected, pageIds);
                  }}
                >
                  <Checkbox
                    checked={isAllPageSelected ? true : isSomePageSelected ? 'indeterminate' : false}
                    aria-label="Select all rows on page"
                    className="size-4 pointer-events-none"
                  />
                </div>
              </th>

              {/* Event (280px) */}
              {columns.event && (
                <SortHeader
                  label="Event"
                  sortKey="id"
                  className="w-[300px] min-w-[300px] max-w-[300px]"
                  pinned={pin('event')}
                  sortConfig={sortConfig}
                  onSort={onSort}
                />
              )}

              {/* Captured (140px) */}
              {columns.captured && (
                <SortHeader
                  label="Captured"
                  sortKey="captured"
                  className="w-[120px]"
                  sortConfig={sortConfig}
                  onSort={onSort}
                />
              )}

              {/* Type / Activity (200px) */}
              {columns.type && (
                <SortHeader
                  label="Type / Activity"
                  sortKey="type"
                  className="w-[260px]"
                  sortConfig={sortConfig}
                  onSort={onSort}
                />
              )}

              {/* Tags: fixed width, so adding a tag never moves the other columns */}
              {showTagsColumn && (
                <SortHeader
                  label="Tags"
                  sortKey="tags"
                  className="w-[200px] min-w-[200px]"
                  sortConfig={sortConfig}
                  onSort={onSort}
                />
              )}

              {/* Device & Asset combined in tablet mode (160px) or separate Device (120px) */}
              {columns.device && (
                <th scope="col" className="text-left text-[11px] font-semibold text-muted-foreground uppercase tracking-wider py-2.5 px-4 w-[140px]">
                  {isTablet && columns.asset ? 'Device & Asset' : 'Device'}
                </th>
              )}

              {/* Asset (120px) - hidden on tablet mode and screens below 1440px */}
              {columns.asset && !isTablet && (
                <th scope="col" className={cn('text-left text-[11px] font-semibold text-muted-foreground uppercase tracking-wider py-2.5 px-4 w-[120px] hidden', assetColumnFrom.show)}>
                  Asset
                </th>
              )}

              {/* Priority (110px) */}
              {columns.priority && (
                <th scope="col" className={cn('text-left text-[11px] font-semibold text-muted-foreground uppercase tracking-wider py-2.5 px-4', columns.case ? 'w-[110px]' : 'w-[150px]')}>
                  Risk
                </th>
              )}

              {/* Status (130px) */}
              {columns.status && (
                <SortHeader
                  label="Status"
                  sortKey="status"
                  className="w-[130px]"
                  sortConfig={sortConfig}
                  onSort={onSort}
                />
              )}

              {/* Case (110px) - hidden on tablet (moves into row menu or chip under Status) */}
              {columns.case && !isTablet && (
                <th className="text-left text-[11px] font-semibold text-muted-foreground uppercase tracking-wider py-2.5 px-4 w-[130px]">
                  Case
                </th>
              )}

              {/* Optional Source column */}
              {columns.source && !isTablet && (
                <th className="text-left text-[11px] font-semibold text-muted-foreground uppercase tracking-wider py-2.5 px-4 w-[120px]">
                  Source
                </th>
              )}

              {/* Actions (96px) */}
              {columns.actions && (
                <th scope="col" {...pin('actions')} className={cn('text-right text-[11px] font-semibold text-muted-foreground uppercase tracking-wider py-2.5 px-1.5', isTablet ? 'w-[148px] min-w-[148px]' : 'w-16 min-w-16')}>
                  Actions
                </th>
              )}
            </tr>
          </thead>

          {/* Table Body */}
          <tbody className="divide-y divide-border">
            {paginatedEvents.map((event) => {
              const isSelected = selectedIds.has(event.id);
              const isActive = activeEventId === event.id;

              return (
                <tr
                  key={event.id}
                  onClick={() => onRowClick(event)}
                  onDoubleClick={() => navigate(`/events/${event.uuid ?? event.id}`)}
                  data-row={isSelected ? 'selected' : isActive ? 'active' : undefined}
                  className={cn('group transition-colors cursor-pointer', rowHeightClass)}
                >
                  {/* Selection Checkbox & 2px accent indicator bar */}
                  <td
                    {...pin('select')}
                    className={cn("text-center", isTablet ? "py-1 px-1.5" : "py-2 px-4")}
                    onClick={(e) => e.stopPropagation()}
                  >
                    {/* 2px accent bar for selected row */}
                    {isSelected && (
                      <div className="absolute left-0 top-0 bottom-0 w-0.5 bg-primary" />
                    )}
                    <div
                      className={cn("flex items-center justify-center cursor-pointer", isTablet ? "size-11" : "size-8")}
                      onClick={() => onToggleSelect(event.id)}
                    >
                      <Checkbox
                        checked={isSelected}
                        aria-label={`Select ${event.id}`}
                        className="size-4 pointer-events-none"
                      />
                    </div>
                  </td>

                  {/* Event: 56x40 Thumbnail + Mono ID link + type icon (280px) */}
                  {columns.event && (
                    <td {...pin('event')} className="py-2 px-4 w-[300px] min-w-[300px] max-w-[300px]">
                      <div className="flex items-center gap-3">
                        {/* 56 by 40 snapshot thumbnail with radius 6 (click opens lightbox preview) */}
                        <div
                          onClick={(e) => {
                            e.stopPropagation();
                            if (event.snapshots[0]) onOpenLightbox?.(event);
                          }}
                          className="w-16 h-11 rounded-[6px] overflow-hidden bg-muted border border-border shrink-0 relative group-hover:border-primary/50 transition-colors cursor-zoom-in"
                          title="Click snapshot to preview in lightbox"
                        >
                          {event.snapshots[0] ? (
                            <img src={event.snapshots[0]} alt={event.id} className="w-full h-full object-cover" loading="lazy" />
                          ) : (
                            <span className="flex h-full w-full items-center justify-center text-muted-foreground" aria-label="No photo">
                              <ClipboardList className="size-4" strokeWidth={1.5} />
                            </span>
                          )}
                          <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent" />
                          {(event as any).clipStatus === 'ready' && (
                            <div className="media_surface absolute bottom-1 right-1 bg-black/75 backdrop-blur-xs p-0.5 rounded text-emerald-400 border border-emerald-500/30" title="Recorded clip available">
                              <Film className="size-2.5 fill-emerald-400/20" />
                            </div>
                          )}
                        </div>

                        {/* ID in mono as link & type icon */}
                        <div className="flex flex-1 flex-col min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span
                              onClick={(e) => {
                                e.stopPropagation();
                                navigate(`/events/${event.uuid ?? event.id}`);
                              }}
                              className="font-mono text-xs font-semibold text-primary hover:underline cursor-pointer"
                              title={`Open ${event.id}`}
                            >
                              {formatId(event.id)}
                            </span>
                            {event.origin === 'manual' ? (
                              <span className="rounded border border-primary/40 bg-primary/10 px-1 text-[10px] font-semibold text-primary">Manual</span>
                            ) : (
                              <Camera className="size-3 text-muted-foreground shrink-0 opacity-70" />
                            )}
                          </div>
                          <span className="text-[11px] text-muted-foreground truncate">{event.detection}</span>
                        </div>
                      </div>
                    </td>
                  )}

                  {/* Captured Relative Time (140px) */}
                  {columns.captured && (
                    <td className="py-2 px-4 whitespace-nowrap text-muted-foreground">
                      <RelativeTime date={event.captured} />
                    </td>
                  )}

                  {/* Type / Activity with muted source underneath (200px) */}
                  {columns.type && (
                    <td className="py-2 px-4">
                      <div className="flex flex-col leading-tight">
                        <span className="font-medium text-foreground truncate">{event.type}</span>
                        <span className="text-[11px] text-muted-foreground/80 flex items-center gap-1 mt-0.5">
                          <Activity className="size-2.5" />
                          <span>{formatEventSourceLabel(event.source)}</span>
                          {showThreat && event.threatId && <span className="truncate">· {threatById(event.threatId).name}</span>}
                        </span>
                      </div>
                    </td>
                  )}

                  {showTagsColumn && (
                    <td className="py-2 px-4 w-[200px] min-w-[200px] max-w-[200px]">
                      <div className="flex items-center gap-1.5">
                        <EventTagCell eventId={event.id} className={showThreat ? 'w-full' : 'w-auto min-w-0'} />
                        {!showThreat && canTag && (
                          <Button
                            variant="outline"
                            size="icon"
                            aria-label={`Edit tags of ${event.id}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setTagEventId(event.id);
                            }}
                            className={cn('shrink-0', isTablet ? 'size-11' : 'size-7')}
                          >
                            <Tag className="size-3.5" />
                          </Button>
                        )}
                      </div>
                    </td>
                  )}

                  {/* Device (120px) - with merged Asset chip on tablet & below 1440px */}
                  {columns.device && (
                    <td className="py-2 px-4 whitespace-nowrap">
                      <div className="flex flex-col gap-1">
                        <DeviceChip deviceId={event.device} status={event.deviceStatus} showDot={showThreat} showConflict={showThreat} className="self-start" />
                        {columns.asset && (
                          <div className={isTablet ? 'block' : assetColumnFrom.merged}>
                            <AssetChip assetId={event.asset} type={event.assetType} />
                          </div>
                        )}
                      </div>
                    </td>
                  )}

                  {/* Asset (120px) - hidden on tablet mode and below 1440px */}
                  {columns.asset && !isTablet && (
                    <td className={cn('py-2 px-4 hidden', assetColumnFrom.show)}>
                      <AssetChip assetId={event.asset} type={event.assetType} />
                    </td>
                  )}

                  {/* Priority (110px) */}
                  {columns.priority && (
                    <td className="py-2 px-4">
                      <EventRiskLevel event={event} showSummary empty="placeholder" />
                    </td>
                  )}

                  {/* Status (130px) - with Case chip under status on tablet mode */}
                  {columns.status && (
                    <td className="py-2 px-4">
                      <div className="flex flex-col gap-1 items-start">
                        <StatusBadge status={event.state} size="sm" />
                        {isTablet && event.caseId && (
                          <span className="inline-flex items-center gap-1 font-mono text-[10.5px] text-foreground bg-muted/60 px-1.5 py-0.5 rounded border border-border">
                            <Briefcase className="size-2.5 text-muted-foreground" />
                            <span>{event.caseId}</span>
                          </span>
                        )}
                      </div>
                    </td>
                  )}

                  {/* Case (110px) - hidden on tablet mode */}
                  {columns.case && !isTablet && (
                    <td className="py-2 px-4 whitespace-nowrap">
                      {event.caseId ? (
                        <span className="inline-flex items-center gap-1 whitespace-nowrap font-mono text-[11px] text-foreground bg-muted/60 px-1.5 py-0.5 rounded border border-border">
                          <Briefcase className="size-2.5 text-muted-foreground" />
                          <span>{event.caseId}</span>
                        </span>
                      ) : (
                        <span className="text-muted-foreground font-mono text-xs">{EMPTY_VALUE}</span>
                      )}
                    </td>
                  )}

                  {/* Optional Source */}
                  {columns.source && !isTablet && (
                    <td className="py-2 px-4 text-xs text-muted-foreground">
                      {event.source}
                    </td>
                  )}

                  {/* Actions: open, add tags and the other row actions */}
                  {columns.actions && (
                    <td
                      {...pin('actions')}
                      className="py-2 px-1.5 text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                      onDoubleClick={(e) => e.stopPropagation()}
                      onKeyDown={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center justify-center">
                        {!canUseRowActions && (
                          <Tooltip>
                            <TooltipTrigger
                              render={
                                <button type="button" aria-label={`Open ${event.id}`} className={rowButton} onClick={() => navigate(`/events/${event.uuid ?? event.id}`)}>
                                  <ChevronRight className={rowIcon} />
                                </button>
                              }
                            />
                            <TooltipContent className="text-xs">Open event</TooltipContent>
                          </Tooltip>
                        )}

                        {canUseRowActions && (
                          <DropdownMenu>
                            <Tooltip>
                              <TooltipTrigger
                                render={
                                  <DropdownMenuTrigger
                                    render={
                                      <button type="button" aria-label={`More actions for ${event.id}`} className={rowButton}>
                                        <MoreHorizontal className={rowIcon} />
                                      </button>
                                    }
                                  />
                                }
                              />
                              <TooltipContent className="text-xs">More actions</TooltipContent>
                            </Tooltip>
                            <DropdownMenuContent align="end" className="w-52 bg-popover border border-border text-xs z-50">
                            <DropdownMenuItem onClick={() => navigate(`/events/${event.uuid ?? event.id}`)} className="cursor-pointer gap-2">
                              <ChevronRight className="size-3.5 text-muted-foreground" />
                              <span>View event</span>
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => navigate(`/events/${event.uuid ?? event.id}?review=1`)} className="cursor-pointer gap-2">
                              <Eye className="size-3.5 text-muted-foreground" />
                              <span>Review</span>
                            </DropdownMenuItem>
                            {canAck && (
                              <DropdownMenuItem
                                disabled={event.state !== 'New'}
                                onClick={() => {
                                  if (event.state === 'New') setAckEventId(event.id);
                                }}
                                className={cn(
                                  'gap-2',
                                  event.state === 'New' ? 'cursor-pointer' : 'opacity-50 cursor-not-allowed'
                                )}
                                title={event.state !== 'New' ? 'Event already acknowledged' : 'Acknowledge event'}
                              >
                                <Check className="size-3.5 text-emerald-500" />
                                <span>Acknowledge</span>
                              </DropdownMenuItem>
                            )}

                            {onStartWorkflow && (
                              <DropdownMenuItem onClick={() => onStartWorkflow(event.id)} className="cursor-pointer gap-2">
                                <ListChecks className="size-3.5 text-muted-foreground" />
                                <span>Start workflow</span>
                              </DropdownMenuItem>
                            )}
                            {!hideCreateCase && (
                            <DropdownMenuItem
                              disabled={!!event.caseId}
                              onClick={() => {
                                if (!event.caseId) onOpenCreateCaseDialog(event.id);
                              }}
                              className={cn(
                                'gap-2',
                                !event.caseId ? 'cursor-pointer' : 'opacity-50 cursor-not-allowed'
                              )}
                              title={event.caseId ? `Case ${event.caseId} already created` : 'Create operational case'}
                            >
                              <Briefcase className="size-3.5 text-amber-500" />
                              <span>Create case</span>
                            </DropdownMenuItem>
                            )}

                            {canTag && (
                              <DropdownMenuItem onClick={() => setTagEventId(event.id)} className="cursor-pointer gap-2">
                                <Tags className="size-3.5 text-muted-foreground" />
                                <span>Add tags</span>
                              </DropdownMenuItem>
                            )}

                            <DropdownMenuItem
                              onClick={() => handleCopyLink(event.id)}
                              className="cursor-pointer gap-2"
                            >
                              <Copy className="size-3.5 text-muted-foreground" />
                              <span>Copy link</span>
                            </DropdownMenuItem>

                            <DropdownMenuItem
                              onClick={() => {
                                addToast(
                                  'info',
                                  `Requested on-demand clip for ${formatId(event.id)} from device.`,
                                  'Clip requested'
                                );
                              }}
                              className="cursor-pointer gap-2"
                            >
                              <Film className="size-3.5 text-primary" />
                              <span>Request clip</span>
                            </DropdownMenuItem>

                            <DropdownMenuSeparator />

                            {event.device ? (
                              <DropdownMenuItem
                                onClick={() => navigate(`/assets/inventory/devices/${formatId(event.device)}`)}
                                className="cursor-pointer gap-2"
                              >
                                <Radio className="size-3.5 text-blue-500" />
                                <span>Open device</span>
                              </DropdownMenuItem>
                            ) : (
                              <DropdownMenuItem disabled className="opacity-50 cursor-not-allowed gap-2" title="No device associated">
                                <Radio className="size-3.5 text-muted-foreground" />
                                <span>Open device</span>
                              </DropdownMenuItem>
                            )}

                            {event.asset ? (
                              <DropdownMenuItem
                                onClick={() => navigate(`/overview?asset=${event.asset}`)}
                                className="cursor-pointer gap-2"
                              >
                                <MapPin className="size-3.5 text-violet-500" />
                                <span>Open asset</span>
                              </DropdownMenuItem>
                            ) : (
                              <DropdownMenuItem disabled className="opacity-50 cursor-not-allowed gap-2" title="No asset associated">
                                <MapPin className="size-3.5 text-muted-foreground" />
                                <span>Open asset</span>
                              </DropdownMenuItem>
                            )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </PinnedScroll>

      {/* Card List for Mobile & Tablet Portrait */}
      <div className={cn("flex flex-col divide-y divide-border min-h-[300px]", isTabletPortrait ? "flex" : "lg:hidden flex")}>
        {paginatedEvents.map((event) => {
          const isSelected = selectedIds.has(event.id);
          const isActive = activeEventId === event.id;

          return (
            <div
              key={event.id}
              onClick={() => onRowClick(event)}
              className={cn(
                'p-3 flex items-start gap-2.5 transition-colors cursor-pointer relative min-h-[72px]',
                isSelected ? 'bg-primary/10 hover:bg-primary/15' : isActive ? 'bg-muted/80' : 'hover:bg-muted/40'
              )}
            >
              {/* 2px accent bar for selected item */}
              {isSelected && <div className="absolute left-0 top-0 bottom-0 w-0.5 bg-primary" />}

              {/* Checkbox (44px hit-area on tablet) */}
              <div
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleSelect(event.id);
                }}
                className="size-11 flex items-center justify-center shrink-0 cursor-pointer -ml-2 -mt-1.5"
              >
                <Checkbox
                  checked={isSelected}
                  aria-label={`Select ${event.id}`}
                  className="size-4 pointer-events-none"
                />
              </div>

              {/* Snapshot thumbnail */}
              <div
                onClick={(e) => {
                  e.stopPropagation();
                  if (event.snapshots[0]) onOpenLightbox?.(event);
                }}
                className="w-16 h-11 rounded-[6px] overflow-hidden bg-slate-900 border border-border/80 shrink-0 relative cursor-zoom-in"
                title="Click snapshot to preview in lightbox"
              >
                {event.snapshots[0] ? (
                  <img src={event.snapshots[0]} alt={event.id} className="w-full h-full object-cover" loading="lazy" />
                ) : (
                  <span className="flex h-full w-full items-center justify-center text-muted-foreground" aria-label="No photo">
                    <ClipboardList className="size-4" strokeWidth={1.5} />
                  </span>
                )}
                {(event as any).clipStatus === 'ready' && (
                  <div className="media_surface absolute bottom-1 right-1 bg-black/75 backdrop-blur-xs p-0.5 rounded text-emerald-400 border border-emerald-500/30" title="Recorded clip available">
                    <Film className="size-2.5 fill-emerald-400/20" />
                  </div>
                )}
              </div>

              {/* Details */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(`/events/${event.uuid ?? event.id}`);
                      }}
                      className="font-mono text-xs font-semibold text-primary hover:underline"
                    >
                      {formatId(event.id)}
                    </span>
                    {event.origin === 'manual' ? (
                              <span className="rounded border border-primary/40 bg-primary/10 px-1 text-[10px] font-semibold text-primary">Manual</span>
                            ) : (
                              <Camera className="size-3 text-muted-foreground shrink-0 opacity-70" />
                            )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] text-muted-foreground whitespace-nowrap">
                      <RelativeTime date={event.captured} />
                    </span>

                    {/* Card Overflow Menu with 44px trigger & 48px items */}
                    <div onClick={(e) => e.stopPropagation()}>
                      <DropdownMenu>
                        <DropdownMenuTrigger render={
                          <button
                            type="button"
                            className="size-11 -mr-2 -my-2 rounded flex items-center justify-center text-muted-foreground hover:text-foreground cursor-pointer focus-visible:outline-none"
                            aria-label="More actions"
                          >
                            <MoreHorizontal className="size-4" />
                          </button>
                        } />
                        <DropdownMenuContent align="end" className="w-52 bg-popover border border-border text-xs z-50">
                          <DropdownMenuItem
                            onClick={() => navigate(`/events/${event.uuid ?? event.id}`)}
                            className="cursor-pointer gap-2 min-h-[48px]"
                          >
                            <ExternalLink className="size-3.5 text-primary" />
                            <span>Open event</span>
                          </DropdownMenuItem>

                          {canAck && (
                            <DropdownMenuItem
                              disabled={event.state !== 'New'}
                              onClick={() => {
                                if (event.state === 'New') setAckEventId(event.id);
                              }}
                              className={cn(
                                'gap-2 min-h-[48px]',
                                event.state === 'New' ? 'cursor-pointer' : 'opacity-50 cursor-not-allowed'
                              )}
                            >
                              <Check className="size-3.5 text-emerald-500" />
                              <span>Acknowledge</span>
                            </DropdownMenuItem>
                          )}

                          <DropdownMenuItem
                            disabled={!!event.caseId}
                            onClick={() => {
                              if (!event.caseId) onOpenCreateCaseDialog(event.id);
                            }}
                            className={cn(
                              'gap-2 min-h-[48px]',
                              !event.caseId ? 'cursor-pointer' : 'opacity-50 cursor-not-allowed'
                            )}
                          >
                            <Briefcase className="size-3.5 text-amber-500" />
                            <span>Create case</span>
                          </DropdownMenuItem>

                          {canTag && (
                            <DropdownMenuItem onClick={() => setTagEventId(event.id)} className="cursor-pointer gap-2 min-h-[48px]">
                              <Tags className="size-3.5 text-muted-foreground" />
                              <span>Add tags</span>
                            </DropdownMenuItem>
                          )}

                          {event.caseId && (
                            <DropdownMenuItem
                              onClick={() => navigate(`/cases/${event.caseId}`)}
                              className="cursor-pointer gap-2 min-h-[48px]"
                            >
                              <Briefcase className="size-3.5 text-primary" />
                              <span>Open case ({event.caseId})</span>
                            </DropdownMenuItem>
                          )}

                          <DropdownMenuItem
                            onClick={() => handleCopyLink(event.id)}
                            className="cursor-pointer gap-2 min-h-[48px]"
                          >
                            <Copy className="size-3.5 text-muted-foreground" />
                            <span>Copy link</span>
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>
                </div>

                <div className="text-xs font-medium text-foreground truncate mt-0.5">
                  {event.type}
                </div>
                {tagsPreview && <EventTagSummary eventId={event.id} className="mt-1" />}

                <div className="flex items-center gap-1.5 flex-wrap mt-2">
                  <EventRiskLevel event={event} />
                  <StatusBadge status={event.state} size="sm" />
                  {event.caseId && (
                    <span className="inline-flex items-center gap-1 font-mono text-[10.5px] text-foreground bg-muted/60 px-1.5 py-0.5 rounded border border-border">
                      <Briefcase className="size-2.5 text-muted-foreground" />
                      <span>{event.caseId}</span>
                    </span>
                  )}
                  <DeviceChip deviceId={event.device} status={event.deviceStatus} />
                  <AssetChip assetId={event.asset} type={event.assetType} />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Pagination Footer */}
      {isTabletPortrait ? (
        <div className="p-3.5 border-t border-border flex items-center justify-between gap-3 bg-card shrink-0">
          <div className="text-xs text-muted-foreground">
            Showing <span className="font-semibold text-foreground tabular-nums">{(currentPage - 1) * rowsPerPage + 1}</span> - <span className="font-semibold text-foreground tabular-nums">{Math.min(currentPage * rowsPerPage, totalEvents)}</span> of <span className="font-semibold text-foreground tabular-nums">{totalEvents}</span>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={currentPage === 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="h-[44px] px-3.5 border-border text-xs gap-1.5 cursor-pointer font-medium"
              title="Previous page"
            >
              <ChevronLeft className="size-4" />
              <span>Prev</span>
            </Button>
            <span className="text-xs font-semibold px-2 tabular-nums">
              {currentPage} / {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={currentPage === totalPages || totalPages === 0}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="h-[44px] px-3.5 border-border text-xs gap-1.5 cursor-pointer font-medium"
              title="Next page"
            >
              <span>Next</span>
              <ChevronRight className="size-4" />
            </Button>
          </div>
        </div>
      ) : (
        <div className="p-3 border-t border-border flex flex-col sm:flex-row items-center justify-between gap-3 bg-card shrink-0">
          <div className="text-xs text-muted-foreground">
            Showing <span className="font-semibold text-foreground tabular-nums">{(currentPage - 1) * rowsPerPage + 1}–{Math.min(currentPage * rowsPerPage, totalEvents)}</span> of{' '}
            <span className="font-semibold text-foreground tabular-nums">{totalEvents}</span> events
          </div>

          <div className="flex items-center gap-6">
            {/* Rows per page selector */}
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span>Rows per page</span>
              <div className="relative h-7 bg-muted/60 border border-border rounded-md flex items-center hover:bg-muted transition-colors">
                <select
                  className="h-full pl-2 pr-6 bg-transparent font-medium text-foreground cursor-pointer outline-none appearance-none text-xs"
                  value={rowsPerPage}
                  onChange={(e) => {
                    setRowsPerPage(Number(e.target.value));
                    setCurrentPage(1);
                  }}
                >
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                </select>
                <ChevronDown className="absolute right-1.5 size-3 text-muted-foreground pointer-events-none" />
              </div>
            </div>

            {/* Page controls */}
            <div className="flex items-center gap-1.5">
              <Button
                variant="outline"
                size="sm"
                disabled={currentPage === 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className={cn("border-border", isTablet ? "h-[44px] w-[44px] p-0" : "size-7 p-0")}
                title="Previous page"
              >
                <ChevronLeft className="size-3.5" />
              </Button>
              <span className="text-xs font-semibold px-2 tabular-nums">
                Page {currentPage} of {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={currentPage === totalPages || totalPages === 0}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className={cn("border-border", isTablet ? "h-[44px] w-[44px] p-0" : "size-7 p-0")}
                title="Next page"
              >
                <ChevronRight className="size-3.5" />
              </Button>
            </div>
          </div>
        </div>
      )}

      <EventTagsDialog eventId={tagEventId} onClose={() => setTagEventId(null)} />
      <AcknowledgeDialog event={allEvents.find((item) => item.id === ackEventId) ?? null} onClose={() => setAckEventId(null)} />
    </div>
  );
};
