import React, { useCallback } from 'react';
import { RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useEvents } from '@/contexts/EventsContext';
import { useToast } from '@/contexts/ToastContext';
import { useEventConnection } from '@/hooks/useEventConnection';
import { cn } from '@/lib/utils';
import type { FalconEvent } from '@/data/events';

export interface InboxHeaderProps {
  filteredEvents: FalconEvent[];
}

const DOT: Record<string, string> = {
  Live: 'bg-status-online',
  Reconnecting: 'bg-status-warning',
  Offline: 'bg-status-offline',
};

/** Event inbox header (staging): connection chip, description and Refresh. */
export const InboxHeader: React.FC<InboxHeaderProps> = () => {
  const { refreshEvents, isRefreshing, incomingNewEventsCount, mergeNewEvents } = useEvents();
  const { addToast } = useToast();
  const connection = useEventConnection();

  const handleRefresh = useCallback(() => {
    try {
      refreshEvents();
      mergeNewEvents();
    } catch {
      addToast('error', 'Could not refresh the events. Try again.');
    }
  }, [refreshEvents, mergeNewEvents, addToast]);

  return (
    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 mb-2 select-none">
      <div className="flex flex-col gap-2">
        <h1 className="sr-only">Event inbox</h1>
        <span role="status" className="inline-flex w-fit items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-0.5 text-xs font-medium text-foreground">
          <span className={cn('size-2 rounded-full', DOT[connection])} aria-hidden="true" />
          {connection}
        </span>
        <p className="text-xs text-muted-foreground max-w-xl">
          Events raised from accepted observations. Open an event to review its evidence and decide whether it needs a case.
        </p>
      </div>
      <Button
        variant="outline"
        size="sm"
        onClick={handleRefresh}
        disabled={isRefreshing}
        className="h-8 px-3 text-xs gap-1.5 font-medium shrink-0"
      >
        <RefreshCw className={cn('size-3.5', isRefreshing ? 'animate-spin text-primary' : 'text-muted-foreground')} />
        <span>Refresh</span>
        {incomingNewEventsCount > 0 && (
          <span className="ml-0.5 rounded-full border border-primary/30 bg-primary/15 px-1.5 text-xs font-bold tabular-nums text-primary">{incomingNewEventsCount} new</span>
        )}
      </Button>
    </div>
  );
};
