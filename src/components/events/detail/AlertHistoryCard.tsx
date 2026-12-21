import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { History, ArrowRight, Cable } from 'lucide-react';
import { useEvents } from '@/contexts/EventsContext';
import { filterEvents } from '@/data/eventSelectors';
import { formatId } from '@/lib/utils';
import type { FalconEvent } from '@/data/events';
import type { EventDetailViewModel } from '@/types/eventDetail';

export interface AlertHistoryCardProps {
  event: FalconEvent | EventDetailViewModel;
}

export const AlertHistoryCard: React.FC<AlertHistoryCardProps> = ({ event }) => {
  const { events } = useEvents();

  const vm = event as EventDetailViewModel;
  // Truthful: NEVER invent a fallback asset like 'CBL-005' when event has no affected asset
  const assetId = vm.affectedAsset?.id || ((event as FalconEvent).asset?.trim() || null);
  const poles = vm.affectedAsset?.connectingAssets || (event as FalconEvent).poles || null;

  const olderCount = useMemo(() => {
    if (!assetId) return 0;
    return filterEvents(events, {
      asset: assetId,
      capturedBefore: event.id,
    }).length;
  }, [events, assetId, event.id]);

  // Render ONLY if the event has a real affected asset AND recorded older events
  if (!assetId || olderCount <= 0) {
    return null;
  }

  const targetInboxUrl = `/events?asset=${encodeURIComponent(assetId)}&captured_before=${encodeURIComponent(event.id)}&from=${encodeURIComponent(event.id)}`;

  return (
    <section
      aria-labelledby="alert-history-heading"
      data-testid="alert-history-card"
      className="flex flex-col rounded-xl border border-border bg-card overflow-hidden select-none"
    >
      {/* 1. Header: Unified 48px anatomy */}
      <div className="h-12 px-4 flex items-center justify-between border-b border-border bg-card">
        <div className="flex items-center gap-2">
          <History className="size-4 text-primary shrink-0 stroke-[1.5]" />
          <h2 id="alert-history-heading" className="text-sm font-semibold text-foreground">
            Alert history
          </h2>
        </div>
        <span className="font-mono text-xs font-semibold text-muted-foreground bg-muted px-2 py-0.5 rounded-md border border-border">
          {formatId(assetId)}
        </span>
      </div>

      {/* 2. Content (20px padding, 24px metric within 24/14/12 scale) */}
      <div className="p-5 flex flex-col gap-4 text-xs font-sans">
        <div className="flex flex-col gap-1">
          <span className="text-2xl font-bold text-foreground tabular-nums tracking-tight leading-8">
            {olderCount}
          </span>
          <span className="text-xs text-muted-foreground font-sans">
            older events recorded on this span
          </span>
        </div>

        {poles && poles.length >= 2 && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground bg-muted p-2.5 rounded-lg border border-border font-sans">
            <Cable className="size-4 shrink-0 text-primary stroke-[1.5]" />
            <span>
              Infrastructure span{' '}
              <span className="font-mono text-foreground font-medium">{formatId(assetId)}</span> (
              {formatId(poles[0])} → {formatId(poles[1])}).
            </span>
          </div>
        )}

        <Link
          to={targetInboxUrl}
          className="text-xs text-primary hover:underline font-medium inline-flex items-center gap-1.5 min-h-[32px] pt-1 cursor-pointer group focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary rounded-xs"
        >
          <span>View all {olderCount} events in Event inbox</span>
          <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5 stroke-[1.5]" />
        </Link>
      </div>
    </section>
  );
};
