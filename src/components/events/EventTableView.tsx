import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ClipboardList,
  Eye,
  MoreHorizontal,
  Tags,
  Check,
  Briefcase,
  ChevronRight,
  Film,
  Copy,
  Radio,
  MapPin,
  ListChecks,
  Tag,
} from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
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
import { usesCases } from '@/features/threats/rules';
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
import { PlainHeader, SortHeader, TablePagination } from '@/components/common/TableParts';
import { DeviceChip } from '@/components/common/DeviceChip';
import { AssetChip } from '@/components/common/AssetChip';
import { RelativeTime } from '@/components/common/RelativeTime';
import { useEvents } from '@/contexts/EventsContext';
import { useToast } from '@/contexts/ToastContext';
import { useUiMode } from '@/hooks/useUiMode';
import { cn, EMPTY_VALUE, formatId } from '@/lib/utils';
import { formatTimelineWindowStart, getCapturedInstant } from '@/lib/dateTime';
import { threatById } from '@/features/threats/rules';
import type { FalconEvent } from '@/data/events';
import { eventSourceText } from '@/data/eventSelectors';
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
  status: true,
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
  onRowClick: (event: FalconEvent) => void;
  sortConfig: { key: string; direction: 'asc' | 'desc' };
  onSort: (key: string) => void;
  columns?: ColumnVisibility;
  density?: 'comfortable' | 'compact';
  currentPage: number;
  setCurrentPage: React.Dispatch<React.SetStateAction<number>>;
  rowsPerPage: number;
  setRowsPerPage: (r: number) => void;
  onOpenCreateCaseDialog: (id: string) => void;
  onOpenLightbox?: (event: FalconEvent) => void;
  /** Consolidated inbox: show the threat of each event under its activity. */
  showThreat?: boolean;
  /** Name the source of each event under its id (with a link to the camera) instead of a street. */
  bySource?: boolean;
  /** A tag every row shares, such as the tag of the threat. It is left out and the column reads "Other tags". */
  hideTagId?: string;
  /** Threat pages have no cases: the row menu drops Create case. */
  hideCreateCase?: boolean;
  /** Event to workflow: given on threats with a workflow page, for roles that may start one. */
  onStartWorkflow?: (id: string) => void;
}

const HEAD_CELL = 'px-3';
const CELL = 'px-3 py-2';
const ID_LINK = 'rounded font-mono text-xs font-semibold text-link hover:text-link-hover hover:underline focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary';
const MENU_ICON = 'size-3.5 text-muted-foreground';

const eventPath = (event: FalconEvent) => `/events/${event.uuid ?? event.id}`;

/** The street of an event, without the site name that every row shares. */
const placeOf = (event: FalconEvent) => event.location?.label?.split(',')[0] ?? EMPTY_VALUE;
/** Where an event came from, in the words of an operator. */
const sourceOf = (event: FalconEvent) => (event.origin === 'manual' ? 'Reported by a person' : 'Camera');

/** Snapshot of an event. It opens the large view, by mouse or keyboard. */
function EventThumbnail({ event, onOpen }: { event: FalconEvent; onOpen?: (event: FalconEvent) => void }) {
  const frame = 'relative h-12 w-20 shrink-0 overflow-hidden rounded-md border border-border bg-muted';
  if (!event.snapshots[0]) {
    return (
      <span className={cn(frame, 'flex items-center justify-center text-muted-foreground')} role="img" aria-label="No photo">
        <ClipboardList className="size-4" strokeWidth={1.5} />
      </span>
    );
  }
  return (
    <button
      type="button"
      aria-label={`Open snapshot of ${event.id}`}
      onClick={(e) => {
        e.stopPropagation();
        onOpen?.(event);
      }}
      className={cn(frame, 'cursor-zoom-in transition-colors hover:border-border-strong focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary')}
    >
      <img src={event.snapshots[0]} alt="" className="h-full w-full object-cover" loading="lazy" />
      {(event as { clipStatus?: string }).clipStatus === 'ready' && (
        <span title="Recorded clip available" className="absolute bottom-0.5 right-0.5 rounded border border-border bg-card p-0.5 text-status-online">
          <Film className="size-2.5" />
        </span>
      )}
    </button>
  );
}

/** Marks an event that a person reported. Camera events, the normal case, carry no mark. */
function ManualMark({ event }: { event: FalconEvent }) {
  if (event.origin !== 'manual') return null;
  return <span className="shrink-0 rounded border border-status-info-border bg-status-info-tint px-1 font-sans text-xs font-medium text-status-info">{event.source === 'Field report' ? 'Field report' : 'Manual'}</span>;
}

/** The source of an event as one line. The camera id opens the camera. */
function SourceLine({ event }: { event: FalconEvent }) {
  const camera = event.origin !== 'manual' && event.device;
  return (
    <span className="truncate text-xs text-muted-foreground">
      {camera ? (
        <>
          Camera{' '}
          <Link to={`/assets/inventory/devices/${encodeURIComponent(event.device!)}`} onClick={(e) => e.stopPropagation()} className={cn(ID_LINK, 'font-medium')}>
            {event.device}
          </Link>
        </>
      ) : (
        eventSourceText(event)
      )}
    </span>
  );
}

function CaseChip({ caseId }: { caseId: string }) {
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">
      <Briefcase className="size-3 text-muted-foreground" strokeWidth={1.5} />
      {caseId}
    </span>
  );
}

/** "21 Dec, 12:30 pm" under the relative time, when the exact time is known. */
function CapturedCell({ captured }: { captured: string }) {
  const instant = getCapturedInstant(captured);
  return (
    <span className="flex flex-col gap-0.5 leading-tight">
      <RelativeTime date={captured} className="text-foreground" />
      {instant?.exact && <span className="font-mono text-xs tabular-nums text-muted-foreground">{formatTimelineWindowStart(instant.date)}</span>}
    </span>
  );
}

export const EventTableView: React.FC<EventTableViewProps> = ({
  events,
  selectedIds,
  onToggleSelect,
  onSelectAllPage,
  onRowClick,
  sortConfig,
  onSort,
  columns = defaultColumnVisibility,
  density = 'comfortable',
  currentPage,
  setCurrentPage,
  rowsPerPage,
  setRowsPerPage,
  onOpenCreateCaseDialog,
  onOpenLightbox,
  showThreat = false,
  bySource = false,
  hideTagId,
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
  // The Tags column takes the room of the separate Asset column, so that column starts on wider screens.
  const assetColumnFrom = showTagsColumn
    ? { show: 'min-[1600px]:table-cell', merged: 'min-[1600px]:hidden block' }
    : { show: '2xl:table-cell', merged: '2xl:hidden block' };

  const rowHeightClass = isTablet ? 'h-16' : density === 'comfortable' ? 'h-16' : 'h-11';
  const rowButton = cn(
    'inline-flex shrink-0 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary',
    isTablet ? 'size-11' : 'size-7',
  );
  const rowIcon = isTablet ? 'size-5' : 'size-4';

  // Sized so that everything up to Device fits at 1440 px without scrolling sideways.
  const eventWidth = showThreat ? 'w-[292px] min-w-[292px] max-w-[292px]' : 'w-[308px] min-w-[308px] max-w-[308px]';
  const sorting = { sortKey: sortConfig.key, direction: sortConfig.direction, onSort };
  const startIndex = (currentPage - 1) * rowsPerPage;
  const paginatedEvents = events.slice(startIndex, startIndex + rowsPerPage);

  const pageIds = paginatedEvents.map((e) => e.id);
  const isAllPageSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.has(id));
  const isSomePageSelected = pageIds.some((id) => selectedIds.has(id)) && !isAllPageSelected;

  return (
    <div className="flex flex-col rounded-xl border border-border bg-card shadow-xs overflow-hidden">
      {/* Scrollable Table Container with Sticky Header (Desktop >= 1024px & Tablet Landscape) */}
      <PinnedScroll label="Events table, scrolls sideways" {...pins} className={cn("min-h-[340px] max-h-[calc(100vh-320px)] overflow-y-auto", isTabletPortrait ? "hidden" : "hidden lg:block")}>
        <table className={cn('pin_table pin_table_strong w-full table-fixed text-left text-xs', columns.case ? 'min-w-[1436px]' : columns.device ? 'min-w-[1326px]' : 'min-w-[1190px]')}>
          {/* Sticky Header */}
          <thead className="sticky top-0 z-20 bg-accent">
            <tr>
              <th {...pin('select')} className={cn("text-center", isTablet ? "w-14 min-w-14 py-1.5 px-1" : "w-12 min-w-12 py-2.5 px-2")}>
                <div
                  className={cn("flex items-center justify-center cursor-pointer", isTablet ? "size-11" : "size-8")}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectAllPage(!isAllPageSelected, pageIds);
                  }}
                >
                  <Checkbox
                    checked={isAllPageSelected} indeterminate={!isAllPageSelected && isSomePageSelected}
                    aria-label="Select all rows on page"
                    className="size-4 pointer-events-none"
                  />
                </div>
              </th>

              {columns.event && <SortHeader label="Event" field="id" {...sorting} cell={pin('event')} className={cn(HEAD_CELL, eventWidth)} />}
              {columns.captured && <SortHeader label="Captured" field="captured" {...sorting} className={cn(HEAD_CELL, 'w-[142px]')} />}
              {columns.type && <SortHeader label="Activity" field="type" {...sorting} className={cn(HEAD_CELL, showThreat ? 'w-[196px]' : 'w-[180px]')} />}
              {columns.status && <SortHeader label="Status" field="status" {...sorting} className={cn(HEAD_CELL, 'w-[128px]')} />}
              {columns.priority && <PlainHeader className={cn(HEAD_CELL, 'w-[148px]')}>Risk</PlainHeader>}
              {/* Fixed width, so adding a tag never moves the other columns. */}
              {showTagsColumn && <SortHeader label={hideTagId ? 'Other tags' : 'Tags'} field="tags" {...sorting} className={cn(HEAD_CELL, 'w-[180px] min-w-[180px]')} />}
              {columns.device && <PlainHeader className={cn(HEAD_CELL, 'w-[136px]')}>{isTablet && columns.asset ? 'Device and asset' : 'Device'}</PlainHeader>}
              {columns.asset && !isTablet && <PlainHeader className={cn(HEAD_CELL, 'hidden w-[120px]', assetColumnFrom.show)}>Asset</PlainHeader>}
              {columns.case && !isTablet && <PlainHeader className={cn(HEAD_CELL, 'w-[110px]')}>Case</PlainHeader>}
              {columns.source && !isTablet && <PlainHeader className={cn(HEAD_CELL, 'w-[120px]')}>Source</PlainHeader>}
              {columns.actions && (
                <PlainHeader cell={pin('actions')} className="w-14 min-w-14 px-1.5">
                  <span className="sr-only">Actions</span>
                </PlainHeader>
              )}
            </tr>
          </thead>

          {/* Table Body */}
          <tbody className="divide-y divide-border">
            {paginatedEvents.map((event) => {
              const isSelected = selectedIds.has(event.id);

              return (
                <tr
                  key={event.id}
                  onClick={() => onRowClick(event)}
                  data-row={isSelected ? 'selected' : undefined}
                  className={cn('cursor-pointer', rowHeightClass)}
                >
                  {/* Selection Checkbox & 2px accent indicator bar */}
                  <td
                    {...pin('select')}
                    className={cn("text-center", isTablet ? "py-1 px-1" : "py-2 px-2")}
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

                  {columns.event && (
                    <td {...pin('event')} className={cn(CELL, eventWidth)}>
                      <div className="flex items-center gap-3">
                        <EventThumbnail event={event} onOpen={onOpenLightbox} />
                        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                          <div className="flex items-center gap-1.5">
                            <Link to={eventPath(event)} onClick={(e) => e.stopPropagation()} className={ID_LINK}>
                              {formatId(event.id)}
                            </Link>
                            {!bySource && <ManualMark event={event} />}
                          </div>
                          {bySource ? (
                            <SourceLine event={event} />
                          ) : (
                            <span className="truncate text-xs text-muted-foreground" title={placeOf(event)}>
                              {placeOf(event)}
                            </span>
                          )}
                        </div>
                      </div>
                    </td>
                  )}

                  {columns.captured && (
                    <td className={cn(CELL, 'whitespace-nowrap')}>
                      <CapturedCell captured={event.captured} />
                    </td>
                  )}

                  {columns.type && (
                    <td className={CELL}>
                      <div className="flex min-w-0 flex-col gap-0.5">
                        <span className="truncate font-medium text-foreground" title={event.type}>
                          {event.type}
                        </span>
                        {!bySource && (
                          <span className="truncate text-muted-foreground">
                            {sourceOf(event)}
                            {showThreat && event.threatId && ` · ${threatById(event.threatId).name}`}
                          </span>
                        )}
                      </div>
                    </td>
                  )}

                  {/* Neutral, so the risk level is the only colour in the row. */}
                  {columns.status && (
                    <td className={CELL}>
                      <div className="flex flex-col items-start gap-1">
                        <StatusBadge status={event.state} size="sm" tone="neutral" className={event.state === 'New' ? undefined : 'text-muted-foreground'} />
                        {isTablet && columns.case && event.caseId && <CaseChip caseId={event.caseId} />}
                      </div>
                    </td>
                  )}

                  {columns.priority && (
                    <td className={CELL}>
                      <EventRiskLevel event={event} showSummary empty="placeholder" className="flex-wrap gap-y-0.5" />
                    </td>
                  )}

                  {showTagsColumn && (
                    <td className={cn(CELL, 'w-[180px] min-w-[180px] max-w-[180px]')}>
                      <div className="flex items-center gap-1">
                        <EventTagCell eventId={event.id} hideTagId={hideTagId} className={showThreat ? 'w-full' : 'w-auto min-w-0'} />
                        {!showThreat && canTag && (
                          <button
                            type="button"
                            aria-label={`Edit tags of ${event.id}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setTagEventId(event.id);
                            }}
                            className={rowButton}
                          >
                            <Tag className="size-3.5" strokeWidth={1.5} />
                          </button>
                        )}
                      </div>
                    </td>
                  )}

                  {columns.device && (
                    <td className={cn(CELL, 'whitespace-nowrap')}>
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

                  {columns.asset && !isTablet && (
                    <td className={cn(CELL, 'hidden', assetColumnFrom.show)}>
                      <AssetChip assetId={event.asset} type={event.assetType} />
                    </td>
                  )}

                  {columns.case && !isTablet && (
                    <td className={cn(CELL, 'whitespace-nowrap')}>
                      {event.caseId ? <CaseChip caseId={event.caseId} /> : <span className="font-mono text-xs text-muted-foreground">{EMPTY_VALUE}</span>}
                    </td>
                  )}

                  {columns.source && !isTablet && <td className={cn(CELL, 'text-muted-foreground')}>{event.source}</td>}

                  {/* Actions: open, add tags and the other row actions */}
                  {columns.actions && (
                    <td
                      {...pin('actions')}
                      className="whitespace-nowrap px-1.5 py-2"
                      onClick={(e) => e.stopPropagation()}
                      onKeyDown={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center justify-center">
                        {!canUseRowActions && (
                          <Tooltip>
                            <TooltipTrigger
                              render={
                                <button type="button" aria-label={`Open ${event.id}`} className={rowButton} onClick={() => navigate(eventPath(event))}>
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
                            <DropdownMenuItem onClick={() => navigate(eventPath(event))} className="cursor-pointer gap-2">
                              <ChevronRight className={MENU_ICON} />
                              <span>View event</span>
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => navigate(`/events/${event.uuid ?? event.id}?review=1`)} className="cursor-pointer gap-2">
                              <Eye className={MENU_ICON} />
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
                                <Check className={MENU_ICON} />
                                <span>Acknowledge</span>
                              </DropdownMenuItem>
                            )}

                            {onStartWorkflow && (
                              <DropdownMenuItem onClick={() => onStartWorkflow(event.id)} className="cursor-pointer gap-2">
                                <ListChecks className={MENU_ICON} />
                                <span>Start workflow</span>
                              </DropdownMenuItem>
                            )}
                            {!hideCreateCase && usesCases(event.threatId) && (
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
                              <Briefcase className={MENU_ICON} />
                              <span>Create case</span>
                            </DropdownMenuItem>
                            )}

                            {canTag && (
                              <DropdownMenuItem onClick={() => setTagEventId(event.id)} className="cursor-pointer gap-2">
                                <Tags className={MENU_ICON} />
                                <span>Add tags</span>
                              </DropdownMenuItem>
                            )}

                            <DropdownMenuItem
                              onClick={() => handleCopyLink(event.id)}
                              className="cursor-pointer gap-2"
                            >
                              <Copy className={MENU_ICON} />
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
                              <Film className={MENU_ICON} />
                              <span>Request clip</span>
                            </DropdownMenuItem>

                            <DropdownMenuSeparator />

                            {event.device ? (
                              <DropdownMenuItem
                                onClick={() => navigate(`/assets/inventory/devices/${formatId(event.device)}`)}
                                className="cursor-pointer gap-2"
                              >
                                <Radio className={MENU_ICON} />
                                <span>Open device</span>
                              </DropdownMenuItem>
                            ) : (
                              <DropdownMenuItem disabled className="opacity-50 cursor-not-allowed gap-2" title="No device associated">
                                <Radio className={MENU_ICON} />
                                <span>Open device</span>
                              </DropdownMenuItem>
                            )}

                            {event.asset ? (
                              <DropdownMenuItem
                                onClick={() => navigate(`/overview?asset=${event.asset}`)}
                                className="cursor-pointer gap-2"
                              >
                                <MapPin className={MENU_ICON} />
                                <span>Open asset</span>
                              </DropdownMenuItem>
                            ) : (
                              <DropdownMenuItem disabled className="opacity-50 cursor-not-allowed gap-2" title="No asset associated">
                                <MapPin className={MENU_ICON} />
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

          return (
            <div
              key={event.id}
              onClick={() => onRowClick(event)}
              className={cn(
                'p-3 flex items-start gap-2.5 transition-colors cursor-pointer relative min-h-[72px]',
                isSelected ? 'bg-muted' : 'hover:bg-muted'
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

              <EventThumbnail event={event} onOpen={onOpenLightbox} />

              {/* Details */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Link to={eventPath(event)} onClick={(e) => e.stopPropagation()} className={ID_LINK}>
                      {formatId(event.id)}
                    </Link>
                    {!bySource && <ManualMark event={event} />}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="whitespace-nowrap">
                      <RelativeTime date={event.captured} />
                    </span>

                    {/* Card Overflow Menu with 44px trigger & 48px items */}
                    <div onClick={(e) => e.stopPropagation()}>
                      <DropdownMenu>
                        <DropdownMenuTrigger render={
                          <button
                            type="button"
                            className="size-11 -mr-2 -my-2 rounded flex items-center justify-center text-muted-foreground hover:text-foreground cursor-pointer focus-visible:outline-hidden"
                            aria-label="More actions"
                          >
                            <MoreHorizontal className="size-4" />
                          </button>
                        } />
                        <DropdownMenuContent align="end" className="w-52 bg-popover border border-border text-xs z-50">
                          <DropdownMenuItem
                            onClick={() => navigate(eventPath(event))}
                            className="cursor-pointer gap-2 min-h-[48px]"
                          >
                            <ChevronRight className={MENU_ICON} />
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
                              <Check className={MENU_ICON} />
                              <span>Acknowledge</span>
                            </DropdownMenuItem>
                          )}

                          {!hideCreateCase && usesCases(event.threatId) && (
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
                            <Briefcase className={MENU_ICON} />
                            <span>Create case</span>
                          </DropdownMenuItem>
                          )}

                          {canTag && (
                            <DropdownMenuItem onClick={() => setTagEventId(event.id)} className="cursor-pointer gap-2 min-h-[48px]">
                              <Tags className={MENU_ICON} />
                              <span>Add tags</span>
                            </DropdownMenuItem>
                          )}

                          {event.caseId && (
                            <DropdownMenuItem
                              onClick={() => navigate(`/cases/${event.caseId}`)}
                              className="cursor-pointer gap-2 min-h-[48px]"
                            >
                              <Briefcase className={MENU_ICON} />
                              <span>Open case ({event.caseId})</span>
                            </DropdownMenuItem>
                          )}

                          <DropdownMenuItem
                            onClick={() => handleCopyLink(event.id)}
                            className="cursor-pointer gap-2 min-h-[48px]"
                          >
                            <Copy className={MENU_ICON} />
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
                {bySource && <SourceLine event={event} />}
                {tagsPreview && <EventTagSummary eventId={event.id} hideTagId={hideTagId} className="mt-1" />}

                <div className="flex items-center gap-1.5 flex-wrap mt-2">
                  <EventRiskLevel event={event} />
                  <StatusBadge status={event.state} size="sm" tone="neutral" />
                  {event.caseId && <CaseChip caseId={event.caseId} />}
                  {!bySource && event.device && <DeviceChip deviceId={event.device} status={event.deviceStatus} />}
                  {event.asset && <AssetChip assetId={event.asset} type={event.assetType} />}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <TablePagination
        range
        page={currentPage}
        pageSize={rowsPerPage}
        total={events.length}
        noun={['event', 'events']}
        onPage={setCurrentPage}
        onPageSize={(size) => {
          setRowsPerPage(size);
          setCurrentPage(1);
        }}
      />

      <EventTagsDialog eventId={tagEventId} onClose={() => setTagEventId(null)} />
      <AcknowledgeDialog event={allEvents.find((item) => item.id === ackEventId) ?? null} onClose={() => setAckEventId(null)} />
    </div>
  );
};
