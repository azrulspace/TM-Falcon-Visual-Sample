import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Briefcase,
  MoreHorizontal,
  Copy,
  FileDown,
  ArrowLeft,
  Code2,
  Video,
  Check,
  AlertCircle,
  Clock,
  CheckCircle2,
  MapPin,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { PriorityBadge } from '@/components/common/PriorityBadge';
import { StatusBadge } from '@/components/common/StatusBadge';
import { PreviewNotice } from '@/features/tags/PreviewNotice';
import { tagsPreview } from '@/features/tags/store';
import { computeEventSla } from '@/config/slaPolicy';
import { getServerNow } from '@/lib/dateTime';
import { useToast } from '@/contexts/ToastContext';
import { devices } from '@/data/devices';
import { stagingDevices } from '@/data/overviewStagingFixtures';
import { formatEventSourceLabel } from '@/lib/eventSourceLabels';
import { cn, formatId } from '@/lib/utils';
import { useUiMode } from '@/hooks/useUiMode';
import type { FalconEvent } from '@/data/events';
import type { EventDetailViewModel } from '@/types/eventDetail';
import { effectivePriority } from '@/data/eventSelectors';
import { RiskBadgeWithAi } from '@/components/common/AiRiskSection';

export interface EventDetailHeaderProps {
  event: FalconEvent | EventDetailViewModel;
  /** The inbox event, which carries the AI level and the level set at acknowledge (TFV 342). */
  riskEvent?: FalconEvent | null;
  /** Opens the acknowledge dialog. Left out for roles without events.acknowledge, so the control is hidden. */
  onAcknowledge?: () => void;
  onOpenCreateCase: () => void;
  onOpenAssign?: () => void;
  onOpenResolve?: () => void;
  onOpenVendorData?: () => void;
  onWatchLive?: () => void;
  updatedNotice?: { time: string; changes: string[] } | null;
}

export const EventDetailHeader: React.FC<EventDetailHeaderProps> = ({
  event,
  riskEvent,
  onAcknowledge,
  onOpenCreateCase,
  onOpenVendorData,
  onWatchLive,
  updatedNotice,
}) => {
  const { isTablet } = useUiMode();
  const navigate = useNavigate();
  const location = useLocation();
  const { addToast } = useToast();

  // Navigation continuity: check if opened from Overview map
  const queryParams = new URLSearchParams(location.search);
  const isFromOverview =
    queryParams.get('source') === 'overview' ||
    sessionStorage.getItem('falcon_last_source') === 'overview';

  const handleBack = () => {
    const proceed = () => {
      if (isFromOverview) {
        sessionStorage.setItem(
          'falcon_return_to_map',
          JSON.stringify({ entityId: event.id, entityType: 'event' })
        );
        navigate(`/overview?selected=${event.id}`);
      } else {
        const stored = sessionStorage.getItem('last_inbox_url');
        if (stored && stored.startsWith('/events')) {
          navigate(stored);
        } else {
          navigate('/events');
        }
      }
    };
    proceed();
  };

  // Truthful device online check for "Watch live"
  const vm = event as EventDetailViewModel;
  const rawDeviceId = vm.sourceDevice?.id || (event as FalconEvent).device || null;
  const stagingDev = rawDeviceId
    ? stagingDevices.find((d) => d.id.toLowerCase() === rawDeviceId.toLowerCase())
    : null;
  const devRecord = rawDeviceId
    ? devices.find((d) => d.id === rawDeviceId || formatId(d.id) === formatId(rawDeviceId))
    : null;

  const isDeviceOnline =
    vm.sourceDevice?.status !== undefined
      ? vm.sourceDevice.status === 'online'
      : stagingDev
      ? stagingDev.status === 'online'
      : devRecord
      ? devRecord.status === 'online'
      : false;

  // Staging event data fields (R9: shared sentence-case source label)
  const priority = (riskEvent && effectivePriority(riskEvent)) || event.priority || 'Low';
  const source = formatEventSourceLabel(event.source);
  const status = (event as EventDetailViewModel).status || (event as FalconEvent).state || 'New';
  const isReviewed =
    Boolean(vm.isReviewed) || status === 'Reviewed' || status === 'Acknowledged' || status === 'Resolved';

  // Capability checks
  const supportsStatus = Boolean((event as unknown as Record<string, unknown>).supportsStatusWorkflow);
  const supportsSla = Boolean((event as unknown as Record<string, unknown>).hasSla);

  const [now, setNow] = useState<Date>(() => getServerNow());
  useEffect(() => {
    if (!supportsSla) return;
    const timer = setInterval(() => {
      setNow(getServerNow());
    }, 30000);
    return () => clearInterval(timer);
  }, [supportsSla]);

  const sla = useMemo(() => {
    if (!supportsSla) return null;
    return computeEventSla({
      priority,
      state: status,
      capturedAt: vm.captured || (event as FalconEvent).captured,
      acknowledgedAt: null,
      now,
    });
  }, [supportsSla, priority, status, vm.captured, event, now]);

  const handleCopyLink = () => {
    navigator.clipboard.writeText(window.location.href);
    addToast('info', 'Event link copied to clipboard');
  };

  const handleCopyId = () => {
    navigator.clipboard.writeText(formatId(event.id));
    addToast('info', `${formatId(event.id)} copied to clipboard`);
  };

  const handleOpenInOverview = () => {
    navigate(`/overview?selected=${encodeURIComponent(formatId(event.id))}`);
  };

  const handleExport = () => {
    addToast('info', 'Export is not available yet.');
  };

  const handleWatchLiveClick = () => {
    if (!isDeviceOnline || !rawDeviceId) return;
    if (onWatchLive) {
      onWatchLive();
    } else {
      navigate(`/live/${encodeURIComponent(formatId(rawDeviceId))}?autostart=1`);
    }
  };

  const handleAcknowledgeClick = () => {
    if (!isReviewed) onAcknowledge?.();
  };

  const offlineReason = rawDeviceId
    ? `Camera ${formatId(rawDeviceId)} is offline. Live view is unavailable until it reconnects.`
    : 'No camera device is attached to this event.';

  return (
    <div className="flex flex-col gap-3 pb-3 border-b border-border select-none">
      {/* 1. Breadcrumb with Back Arrow */}
      <div className="flex items-center text-xs text-muted-foreground font-sans">
        <button
          type="button"
          onClick={handleBack}
          className={cn(
            'hover:text-primary transition-colors flex items-center gap-1.5 font-medium cursor-pointer rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
            isTablet ? 'min-h-[44px]' : 'min-h-[32px]'
          )}
          title={isFromOverview ? 'Return to Overview map' : 'Return to Event inbox'}
        >
          <ArrowLeft className={isTablet ? 'size-4 stroke-[1.5]' : 'size-3.5 stroke-[1.5]'} />
          <span>{isFromOverview ? 'Overview' : 'Event inbox'}</span>
        </button>
        <span className="mx-2 text-border">/</span>
        <span className="font-mono text-foreground font-semibold">
          {formatId(event.id)}
        </span>
        {!isFromOverview && (
          <button
            type="button"
            onClick={handleBack}
            className={cn('ml-auto inline-flex items-center gap-1.5 font-medium hover:text-primary rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary', isTablet ? 'min-h-[44px]' : 'min-h-[32px]')}
          >
            <ArrowLeft className="size-3.5" strokeWidth={1.5} />
            Back to Event inbox
          </button>
        )}
      </div>

      {/* 2. Main Title Row & Staging Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        {/* Title & Chips */}
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex flex-wrap items-center gap-2 leading-8">
            <span className="font-mono font-bold">{formatId(event.id)}</span>
            <span className="text-muted-foreground font-normal">·</span>
            <span className="font-sans">{event.type}</span>
          </h1>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Neutral Edge-service chip (24px height, solid token surface) */}
            <span className="h-6 px-2 rounded-md text-xs font-sans font-medium bg-muted text-muted-foreground border border-border inline-flex items-center">
              {source}
            </span>

            {/* Acknowledged level, with the AI level beside it when they differ (TFV 342 FR 8) */}
            {riskEvent ? <RiskBadgeWithAi event={riskEvent} /> : <PriorityBadge priority={priority} size="default" />}

            {supportsStatus && <StatusBadge status={status} size="default" />}

            {/* Tag changes on this page are kept in this browser only. */}
            {tagsPreview && <PreviewNotice />}

            {/* Transient Updated Chip */}
            {updatedNotice && (
              <Tooltip>
                <TooltipTrigger
                  render={
                    <div className="h-6 px-2 rounded-md bg-primary/10 text-primary border border-primary/30 text-xs font-sans font-medium flex items-center gap-1.5 cursor-help">
                      <span className="size-1.5 rounded-full bg-primary" />
                      <span>Updated at {updatedNotice.time}</span>
                    </div>
                  }
                />
                <TooltipContent side="bottom" className="text-xs font-sans">
                  <div className="flex flex-col gap-0.5">
                    <span className="font-semibold text-foreground">Recent changes:</span>
                    {updatedNotice.changes.map((c, i) => (
                      <span key={i} className="text-muted-foreground">• {c}</span>
                    ))}
                  </div>
                </TooltipContent>
              </Tooltip>
            )}
          </div>
        </div>

        {/* Staging Action Order: Review, Create case (sole primary), Watch live, Overflow */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Acknowledge opens the dialog that sets the risk level (TFV 342). Hidden without events.acknowledge. */}
          {(onAcknowledge || isReviewed) && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleAcknowledgeClick}
              disabled={isReviewed}
              data-testid="header-acknowledge-btn"
              className={cn(
                isTablet ? 'h-11 px-4 text-sm gap-2' : 'h-9 px-3.5 text-xs gap-1.5',
                'border-border hover:bg-muted text-foreground font-medium rounded-lg cursor-pointer disabled:opacity-60 disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2'
              )}
              title={isReviewed ? 'This event is acknowledged. Its risk level cannot change.' : 'Acknowledge and set the risk level (E)'}
            >
              {isReviewed && <Check className="size-4 text-emerald-500 stroke-[1.5]" />}
              <span>{isReviewed ? 'Acknowledged' : 'Acknowledge'}</span>
            </Button>
          )}

          {/* Primary Action: Create case (sole primary button on page) */}
          <Button
            size="sm"
            onClick={onOpenCreateCase}
            data-testid="header-create-case-btn"
            className={cn(
              isTablet ? 'h-11 px-4 text-sm gap-2' : 'h-9 px-4 text-xs gap-1.5',
              'bg-primary hover:bg-primary/90 text-primary-foreground font-semibold rounded-lg cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2'
            )}
            title="Create operational case (C)"
          >
            <Briefcase className="size-4 stroke-[1.5]" />
            <span>Create case</span>
          </Button>

          {/* Secondary Action: Watch live (disabled with accessible reason when offline) */}
          <Tooltip>
            <TooltipTrigger
              render={
                <span className="inline-flex">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!isDeviceOnline}
                    onClick={handleWatchLiveClick}
                    data-testid="header-watch-live-btn"
                    className={cn(
                      isTablet ? 'h-11 px-4 text-sm gap-2' : 'h-9 px-3.5 text-xs gap-1.5',
                      'border-border hover:bg-muted text-foreground font-medium rounded-lg disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2'
                    )}
                    aria-description={!isDeviceOnline ? offlineReason : undefined}
                  >
                    <Video className="size-4 stroke-[1.5]" />
                    <span>Watch live</span>
                  </Button>
                </span>
              }
            />
            <TooltipContent side="bottom" className="text-xs font-sans">
              {isDeviceOnline ? 'Watch live camera stream' : offlineReason}
            </TooltipContent>
          </Tooltip>

          {/* Overflow Menu */}
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <button
                  type="button"
                  className={cn(
                    isTablet ? 'size-11' : 'size-9',
                    'rounded-lg hover:bg-muted flex items-center justify-center text-muted-foreground hover:text-foreground border border-border cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2'
                  )}
                  aria-label="More actions"
                >
                  <MoreHorizontal className="size-4 stroke-[1.5]" />
                </button>
              }
            />
            <DropdownMenuContent
              align="end"
              className="w-52 text-xs bg-popover border border-border z-50"
            >
              <DropdownMenuItem
                onClick={handleCopyLink}
                className={cn('cursor-pointer gap-2.5', isTablet && 'h-11 text-sm')}
              >
                <Copy className="size-4 text-muted-foreground stroke-[1.5]" />
                <span>Copy link</span>
              </DropdownMenuItem>

              <DropdownMenuItem
                onClick={handleCopyId}
                className={cn('cursor-pointer gap-2.5', isTablet && 'h-11 text-sm')}
              >
                <Copy className="size-4 text-muted-foreground stroke-[1.5]" />
                <span>Copy event ID</span>
              </DropdownMenuItem>

              <DropdownMenuItem
                onClick={handleOpenInOverview}
                className={cn('cursor-pointer gap-2.5', isTablet && 'h-11 text-sm')}
              >
                <MapPin className="size-4 text-muted-foreground stroke-[1.5]" />
                <span>Open in Overview map</span>
              </DropdownMenuItem>

              {onOpenVendorData && (
                <DropdownMenuItem
                  onClick={onOpenVendorData}
                  className={cn('cursor-pointer gap-2.5', isTablet && 'h-11 text-sm')}
                >
                  <Code2 className="size-4 text-muted-foreground stroke-[1.5]" />
                  <span>View raw payload</span>
                </DropdownMenuItem>
              )}

              <DropdownMenuSeparator />

              <DropdownMenuItem
                onClick={handleExport}
                disabled
                className={cn('gap-2.5 opacity-60', isTablet && 'h-11 text-sm')}
              >
                <FileDown className="size-4 text-muted-foreground stroke-[1.5]" />
                <span>Export (Not available yet)</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* 3. Optional SLA strip (only if backend supports SLA) */}
      {supportsStatus && supportsSla && (
        <div className="flex items-center justify-between gap-4 overflow-x-auto pt-1 w-full flex-nowrap shrink-0">
          <div
            data-testid="sla-chip"
            className={cn(
              'flex items-center gap-2 px-3 py-1 rounded-md border text-xs font-medium tabular-nums transition-colors shrink-0 whitespace-nowrap',
              sla?.badgeClass || 'bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-400'
            )}
          >
            {sla?.status === 'overdue' ? (
              <AlertCircle className="size-4 text-red-500 shrink-0 stroke-[1.5]" />
            ) : sla?.status === 'warning' ? (
              <Clock className="size-4 text-amber-500 shrink-0 stroke-[1.5]" />
            ) : (
              <CheckCircle2 className="size-4 text-emerald-500 shrink-0 stroke-[1.5]" />
            )}
            <span>{sla?.text}</span>
          </div>
        </div>
      )}
    </div>
  );
};
