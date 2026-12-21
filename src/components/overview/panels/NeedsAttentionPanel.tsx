import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle, ChevronRight, Router, TriangleAlert, type LucideIcon } from 'lucide-react';
import { PriorityBadge } from '@/components/common/PriorityBadge';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/ui/button';
import { useOverview } from '@/contexts/OverviewContext';
import { attentionDevices } from '@/data/overviewStagingFixtures';
import { useUserManualEvents } from '@/components/overview/useUserManualEvents';
import { formatOverviewRelativeMYT } from '@/lib/dateTime';
import { cn } from '@/lib/utils';
import { PanelHeader } from './PanelHeader';

type AttentionTab = 'events' | 'devices';

interface AttentionRow {
  id: string;
  title: string;
  time: string;
  badge: React.ReactNode;
  icon: LucideIcon;
  iconClass: string;
  onOpen: () => void;
}

/** One record of the list: icon tile, id and time, then what it is and its badge. */
function Row({ row, selected }: { row: AttentionRow; selected: boolean }) {
  const Icon = row.icon;
  return (
    <button
      type="button"
      onClick={row.onOpen}
      aria-current={selected || undefined}
      className={cn('flex w-full cursor-pointer items-center gap-3 rounded-lg border p-2.5 text-left text-xs transition-colors focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary', selected ? 'border-transparent bg-status-info-tint ring-1 ring-inset ring-primary' : 'border-border bg-card hover:border-border-strong')}
    >
      <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-md', row.iconClass)}>
        <Icon className="size-4" />
      </span>
      <span className="min-w-0 flex-1 space-y-1">
        <span className="flex items-center justify-between gap-2">
          <span className="truncate font-mono font-semibold text-foreground">{row.id}</span>
          <span className="shrink-0 text-muted-foreground">{row.time}</span>
        </span>
        <span className="flex items-center justify-between gap-2">
          <span className="truncate text-muted-foreground">{row.title}</span>
          {row.badge}
        </span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
    </button>
  );
}

/** Needs attention: the events waiting for a review and the devices that lost contact. */
export const NeedsAttentionPanel: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { selectEntity, selectedEntity, closePopup, summaryFilter, eventsCountLabel, overviewEvents, bellBadgeLabel, timeMode, historyRange } = useOverview();
  const navigate = useNavigate();
  const [tab, setTab] = useState<AttentionTab>(summaryFilter === 'attention' ? 'devices' : 'events');
  const [shownFilter, setShownFilter] = useState(summaryFilter);
  if (summaryFilter !== shownFilter) {
    setShownFilter(summaryFilter);
    setTab(summaryFilter === 'attention' ? 'devices' : 'events');
  }
  const added = useUserManualEvents();

  const rows = useMemo<Record<AttentionTab, AttentionRow[]>>(
    () => ({
      events: [
        // Events the user created here come first. They open their own page.
        ...added.map((event) => ({
          id: event.id,
          title: event.title,
          time: formatOverviewRelativeMYT(event.captured),
          badge: <PriorityBadge priority={event.priority} label={`${event.priority} priority`} showIcon={false} />,
          icon: TriangleAlert,
          iconClass: 'bg-status-info-tint text-status-info',
          onOpen: () => navigate(`/events/${event.routeId}`),
        })),
        ...overviewEvents.map((event) => ({
          id: event.id,
          title: event.title,
          time: formatOverviewRelativeMYT(event.capturedAt),
          badge: <PriorityBadge priority={event.priority} label={`${event.priority} priority`} showIcon={false} />,
          icon: TriangleAlert,
          iconClass: 'bg-status-info-tint text-status-info',
          onOpen: () => selectEntity('event', event.id, { fly: true, source: 'panel' }),
        })),
      ],
      devices: attentionDevices.map((device) => ({
        id: device.id,
        title: device.alias ?? device.id,
        time: formatOverviewRelativeMYT(device.lastContactAt),
        badge: <StatusBadge status={device.status} label={device.connectivity} showIcon={false} />,
        icon: Router,
        iconClass: 'bg-status-offline-tint text-status-offline',
        onOpen: () => selectEntity('device', device.id, { fly: true, source: 'panel' }),
      })),
    }),
    [added, overviewEvents, selectEntity, navigate],
  );

  const tabs: { key: AttentionTab; label: string; count: string; href: string; all: string; empty: string }[] = [
    { key: 'events', label: 'Events', count: eventsCountLabel, href: '/events', all: 'View all events', empty: timeMode === 'History' && !historyRange ? 'Pick dates to see the events of that time.' : 'No events to review.' },
    { key: 'devices', label: 'Devices', count: String(attentionDevices.length), href: '/assets/inventory', all: 'View all devices', empty: 'No devices need attention right now.' },
  ];
  const active = tabs.find((item) => item.key === tab)!;

  return (
    <div id="needs-attention-panel" className="flex max-h-full min-h-0 flex-col text-foreground" data-testid="needs-attention-panel">
      <PanelHeader title="Needs attention" badge={bellBadgeLabel} badgeClass="bg-destructive text-destructive-foreground" onClose={onClose} />
      <div role="tablist" aria-label="Needs attention" className="flex shrink-0 gap-1 border-b border-border px-3.5">
        {tabs.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={tab === item.key}
            onClick={() => {
              if (tab !== item.key) closePopup();
              setTab(item.key);
            }}
            className={cn(
              'relative flex min-h-9 cursor-pointer items-center gap-1.5 px-2 text-xs font-semibold focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary',
              tab === item.key ? 'text-foreground after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-primary' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {item.label}
            <span className="rounded-full bg-muted px-1.5 font-mono tabular-nums">{item.count}</span>
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto p-2" role="tabpanel" aria-label={active.label}>
        {rows[tab].length ? (
          rows[tab].map((row) => <Row key={row.id} row={row} selected={selectedEntity?.id === row.id} />)
        ) : (
          <div className="flex flex-col items-center gap-1.5 p-6 text-center text-xs text-muted-foreground">
            <CheckCircle className="size-5" />
            {active.empty}
          </div>
        )}
      </div>
      <div className="shrink-0 border-t border-border p-2">
        <Button variant="outline" className="h-9 w-full gap-1.5 text-xs" onClick={() => navigate(active.href)}>
          {active.all}
          <ArrowRight className="size-3.5" />
        </Button>
      </div>
    </div>
  );
};
