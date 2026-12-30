import { EMPTY_VALUE } from '@/lib/utils';
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { DeviceChip } from '@/components/common/DeviceChip';
import { AssetChip } from '@/components/common/AssetChip';
import { formatEventDate, formatRelativeTime } from '@/lib/dateTime';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { Info, UserX, Search, Check } from 'lucide-react';
import { useEvents } from '@/contexts/EventsContext';
import { useToast } from '@/contexts/ToastContext';
import { formatId } from '@/lib/utils';
import type { FalconEvent } from '@/data/events';
import type { EventDetailViewModel } from '@/types/eventDetail';

export interface KeyFactsCardProps {
  /** Set for a manual event: who created it and when. */
  manual?: { createdBy: string; createdAt: string } | null;
  event: FalconEvent | EventDetailViewModel;
  /** Left out for threats that do not work with cases. */
  onOpenCreateCase?: () => void;
}

const ANALYSTS = [
  { name: 'Farah Zulkifli', role: 'Patrol Team Lead', avatar: 'FZ', status: 'Online' },
  { name: 'Haris Danial', role: 'Field Operations Specialist', avatar: 'HD', status: 'In Field' },
  { name: 'Siti Aminah', role: 'CCTV Triage Analyst', avatar: 'SA', status: 'Online' },
  { name: 'Azman Ali', role: 'Fiber Infrastructure Engineer', avatar: 'AA', status: 'Online' },
  { name: 'Nurul Huda', role: 'Physical Security Ops', avatar: 'NH', status: 'On Duty' },
];

export const KeyFactsCard: React.FC<KeyFactsCardProps> = ({
  event,
  onOpenCreateCase,
  manual = null,
}) => {
  const { assignEvent } = useEvents();
  const { addToast } = useToast();
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const vm = event as EventDetailViewModel;
  const deviceId = vm.sourceDevice?.id || (event as FalconEvent).device || null;
  const deviceStatus = vm.sourceDevice?.status || (event as FalconEvent).deviceStatus;
  // Truthful: ONLY show Affected asset when actually present in data (NEVER fallback to CBL-001)
  const assetId = vm.affectedAsset?.id || ((event as FalconEvent).asset?.trim() || null);

  const capturedRaw = vm.capturedAt || vm.captured || (event as FalconEvent).captured;
  const capturedFormatted = capturedRaw ? `${formatEventDate(capturedRaw)} MYT` : EMPTY_VALUE;

  // A manual event shows when it was reported (TFV 358); a camera event when it was ingested.
  const ingestedRaw = manual ? vm.receivedAt || (event as FalconEvent).receivedAt || null : vm.ingestedAt || vm.receivedAt || (event as FalconEvent).receivedAt || null;
  const ingestedFormatted = ingestedRaw ? `${formatEventDate(ingestedRaw)} MYT` : null;
  const capturedRelative = vm.capturedRelative || (capturedRaw ? formatRelativeTime(capturedRaw) : '');
  const ingestedRelative = vm.ingestedRelative || (ingestedRaw ? formatRelativeTime(ingestedRaw) : null);

  // Show assignee row ONLY when explicitly present on event record
  const currentAssignee = event.assignee || null;
  const hasAssigneeCapability = Boolean(currentAssignee);

  const filteredAnalysts = ANALYSTS.filter(
    (a) =>
      a.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      a.role.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleSelectAssignee = (name: string) => {
    assignEvent(event.id, name);
    addToast('success', `Assigned event ${formatId(event.id)} to ${name}`);
    setPopoverOpen(false);
    setSearchQuery('');
  };

  const handleUnassign = () => {
    assignEvent(event.id, '');
    addToast('info', `Unassigned analyst from event ${formatId(event.id)}`);
    setPopoverOpen(false);
    setSearchQuery('');
  };

  return (
    <section
      aria-labelledby="key-facts-heading"
      data-testid="key-facts-card"
      className="flex flex-col rounded-xl border border-border bg-card overflow-hidden select-none"
    >
      {/* 1. Header: Unified 48px anatomy */}
      <div className="h-12 px-4 flex items-center justify-between border-b border-border bg-card">
        <div className="flex items-center gap-2">
          <Info className="size-4 text-primary shrink-0 stroke-[1.5]" />
          <h2 id="key-facts-heading" className="text-sm font-semibold text-foreground">
            Key operational facts
          </h2>
        </div>
      </div>

      {/* 2. Facts Rows (44px min-height, 1px divider) */}
      <div className="px-5 py-2 flex flex-col text-xs font-sans">
        {/* Source Device (a manual event has none, TFV 358) */}
        <div className="flex items-center justify-between gap-3 min-h-[44px] py-2 border-b border-border">
          <span className="text-xs text-muted-foreground font-normal shrink-0">Source device</span>
          {manual ? <span className="text-xs text-muted-foreground">No device (manual event)</span> : <DeviceChip deviceId={deviceId} status={deviceStatus} />}
        </div>

        {/* Creator of a manual event (FR 12, AC 9) */}
        {manual && (
          <>
            <div className="flex items-center justify-between gap-3 min-h-[44px] py-2 border-b border-border">
              <span className="text-xs text-muted-foreground font-normal shrink-0">Created by</span>
              <span className="text-xs font-medium text-foreground">{manual.createdBy}</span>
            </div>
            <div className="flex items-center justify-between gap-3 min-h-[44px] py-2 border-b border-border">
              <span className="text-xs text-muted-foreground font-normal shrink-0">Created</span>
              <span className="text-xs font-medium text-foreground tabular-nums">{manual.createdAt ? `${formatEventDate(manual.createdAt)} MYT` : EMPTY_VALUE}</span>
            </div>
          </>
        )}

        {/* Affected Asset — ONLY rendered if data supplies it */}
        {assetId && (
          <div
            data-testid="key-fact-affected-asset"
            className="flex items-center justify-between gap-3 min-h-[44px] py-2 border-b border-border"
          >
            <span className="text-xs text-muted-foreground font-normal shrink-0">Affected asset</span>
            <span className="flex flex-wrap items-center justify-end gap-1.5">
              <AssetChip assetId={assetId} />
            </span>
          </div>
        )}

        {/* Case (plain text + link, NEVER a primary button) */}
        {(event.caseId || onOpenCreateCase) && (
        <div className="flex items-center justify-between gap-3 min-h-[44px] py-2 border-b border-border">
          <span className="text-xs text-muted-foreground font-normal shrink-0">Case</span>
          {event.caseId ? (
            <Link
              to={`/cases/${encodeURIComponent(event.caseId)}`}
              className="font-mono text-xs font-semibold text-primary hover:underline focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary rounded-xs"
            >
              {formatId(event.caseId)}
            </Link>
          ) : (
            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-muted-foreground">No case</span>
              <span className="text-muted-foreground">·</span>
              <button
                type="button"
                onClick={onOpenCreateCase}
                className="h-6 inline-flex items-center text-primary hover:underline font-medium cursor-pointer focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary rounded-xs"
              >
                Create case
              </button>
            </div>
          )}
        </div>
        )}

        {/* Captured Timestamp */}
        <div className="flex items-center justify-between gap-3 min-h-[44px] py-2 border-b border-border last:border-b-0">
          <span className="text-xs text-muted-foreground font-normal shrink-0">{manual ? 'Happened' : 'Captured'}</span>
          <div className="flex flex-wrap items-center justify-end gap-1.5 text-right font-sans">
            <span className="text-xs font-medium text-foreground tabular-nums">
              {capturedFormatted}
            </span>
            {capturedRelative && capturedRelative !== EMPTY_VALUE && (
              <span className="text-xs text-muted-foreground">({capturedRelative})</span>
            )}

          </div>
        </div>

        {/* Ingested Timestamp */}
        {ingestedFormatted && (
          <div className="flex items-center justify-between gap-3 min-h-[44px] py-2 border-b border-border last:border-b-0">
            <span className="text-xs text-muted-foreground font-normal shrink-0">{manual ? 'Reported' : 'Received'}</span>
            <div className="flex flex-wrap items-center justify-end gap-1.5 text-right font-sans">
              <span className="text-xs font-medium text-foreground tabular-nums">
                {ingestedFormatted}
              </span>
              {ingestedRelative && ingestedRelative !== EMPTY_VALUE && (
                <span className="text-xs text-muted-foreground">({ingestedRelative})</span>
              )}

            </div>
          </div>
        )}

        {/* Assignee (Shown only when field exists) */}
        {hasAssigneeCapability && (
          <div className="flex items-center justify-between gap-3 min-h-[44px] py-2 last:border-b-0">
            <span className="text-xs text-muted-foreground font-normal shrink-0">
              Assigned analyst
            </span>
            <div className="flex items-center gap-1.5">
              <Popover open={popoverOpen} onOpenChange={setPopoverOpen}>
                <PopoverTrigger
                  render={
                    <button
                      type="button"
                      className="flex items-center gap-1.5 px-2.5 py-1 rounded-md hover:bg-muted text-foreground transition-colors cursor-pointer text-xs border border-border"
                      title="Assign analyst"
                    >
                      <div className="flex items-center gap-1.5 font-medium">
                        <span className="size-2 rounded-full bg-emerald-500" />
                        <span>{currentAssignee}</span>
                      </div>
                    </button>
                  }
                />
                <PopoverContent align="end" className="w-64 p-2 bg-popover border-border">
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center gap-2 px-2 py-1 bg-muted rounded border border-border">
                      <Search className="size-3.5 text-muted-foreground stroke-[1.5]" />
                      <input
                        type="text"
                        placeholder="Name of the analyst"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="bg-transparent text-xs text-foreground placeholder:text-muted-foreground focus:outline-hidden w-full"
                      />
                    </div>
                    <div className="flex flex-col gap-0.5 max-h-48 overflow-y-auto">
                      {filteredAnalysts.map((a) => (
                        <button
                          key={a.name}
                          type="button"
                          onClick={() => handleSelectAssignee(a.name)}
                          className="flex items-center justify-between p-2 rounded hover:bg-muted text-left text-xs transition-colors cursor-pointer"
                        >
                          <div className="flex flex-col">
                            <span className="font-medium text-foreground">{a.name}</span>
                            <span className="text-muted-foreground text-xs">{a.role}</span>
                          </div>
                          {currentAssignee === a.name && (
                            <Check className="size-3.5 text-primary stroke-[1.5]" />
                          )}
                        </button>
                      ))}
                    </div>
                    {currentAssignee && (
                      <button
                        type="button"
                        onClick={handleUnassign}
                        className="flex items-center gap-1.5 p-1.5 text-xs text-rose-500 hover:bg-rose-500/10 rounded transition-colors cursor-pointer mt-1 border-t border-border"
                      >
                        <UserX className="size-3.5 stroke-[1.5]" />
                        <span>Unassign</span>
                      </button>
                    )}
                  </div>
                </PopoverContent>
              </Popover>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
