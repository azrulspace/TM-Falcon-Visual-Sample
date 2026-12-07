import React, { useCallback } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Download, Plus, RefreshCw } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAppContext } from '@/contexts/AppContext';
import { getRoleFromAccountLabel } from '@/lib/permissions';
import { canCreateManualEvent } from '@/features/manualEvents/rules';
import { manualEventsStore } from '@/features/manualEvents/store';
import { Button } from '@/components/ui/button';
import { useEvents } from '@/contexts/EventsContext';
import { useToast } from '@/contexts/ToastContext';
import { useEventConnection } from '@/hooks/useEventConnection';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';
import { exportEventsToCsv } from '@/data/eventSelectors';
import type { FalconEvent } from '@/data/events';

export interface InboxHeaderProps {
  filteredEvents: FalconEvent[];
}

const DOT: Record<string, string> = {
  Live: 'bg-status-online',
  Reconnecting: 'bg-status-warning',
  Offline: 'bg-status-offline',
};

/**
 * Event inbox header: breadcrumb, title with the connection chip, Refresh and Export, and the
 * one line description. The connection chip follows the state chosen in Prototype tools.
 */
export const InboxHeader: React.FC<InboxHeaderProps> = ({ filteredEvents }) => {
  const { refreshEvents, isRefreshing, incomingNewEventsCount, mergeNewEvents } = useEvents();
  const { addToast } = useToast();
  const connection = useEventConnection();
  const { isTablet } = useUiMode();
  const button = cn('gap-1.5 font-medium', isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs');
  const navigate = useNavigate();
  const { accountLabel } = useAppContext();
  // Only events.create_manual sees Create event (TFV 358 AC 1, AC 2).
  const canCreate = canCreateManualEvent(getRoleFromAccountLabel(accountLabel)) && manualEventsStore.available;

  const handleRefresh = useCallback(() => {
    try {
      refreshEvents();
      mergeNewEvents();
    } catch {
      addToast('error', 'Could not refresh the events. Try again.');
    }
  }, [refreshEvents, mergeNewEvents, addToast]);

  const handleExport = useCallback(() => {
    if (!filteredEvents.length) {
      addToast('info', 'No events to export for these filters.');
      return;
    }
    try {
      exportEventsToCsv(filteredEvents);
      addToast('success', `Exported ${filteredEvents.length} events to CSV.`);
    } catch {
      addToast('error', 'Could not export the CSV. Try again.');
    }
  }, [filteredEvents, addToast]);

  return (
    <header className="flex flex-col gap-2 select-none">
      <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <Link to="/overview" className="hover:text-foreground transition-colors">
          Falcon
        </Link>
        <ChevronRight className="size-3" />
        <span className="font-semibold text-foreground">Event inbox</span>
      </nav>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Event inbox</h1>
          <span role="status" className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-0.5 text-xs font-medium text-foreground">
            <span className={cn('size-2 rounded-full', DOT[connection])} aria-hidden="true" />
            {connection}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleRefresh} disabled={isRefreshing} className={button}>
            <RefreshCw className={cn('size-3.5', isRefreshing ? 'animate-spin text-primary' : 'text-muted-foreground')} />
            <span>Refresh</span>
            {incomingNewEventsCount > 0 && (
              <span className="ml-0.5 rounded-full border border-primary/30 bg-primary/15 px-1.5 text-xs font-bold tabular-nums text-primary">{incomingNewEventsCount} new</span>
            )}
          </Button>
          <Button variant="outline" size="sm" onClick={handleExport} className={button}>
            <Download className="size-3.5 text-muted-foreground" />
            <span>Export</span>
          </Button>
          {canCreate && (
            <Button size="sm" onClick={() => navigate('/events/new')} className={cn(button, 'font-semibold')}>
              <Plus className="size-3.5" />
              <span>Create event</span>
            </Button>
          )}
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        Events raised from accepted observations. Open an event to review its evidence and decide whether it needs a case.
      </p>
    </header>
  );
};
