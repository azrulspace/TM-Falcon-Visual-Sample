import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, CalendarDays, CheckCircle, ChevronLeft, ChevronRight, EyeOff, Router } from 'lucide-react';
import { PriorityBadge } from '@/components/common/PriorityBadge';
import { SegmentedRadio } from '@/components/common/SegmentedRadio';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/ui/button';
import { useOverview } from '@/contexts/OverviewContext';
import { effectivePriority } from '@/data/eventSelectors';
import type { FalconEvent } from '@/data/events';
import { onlyCameraOf, raisedBy } from '@/data/overviewEvents';
import { ATTENTION_PAGE_SIZE, attentionDevices } from '@/data/overviewStagingFixtures';
import { threatById, threatPath } from '@/features/threats/rules';
import { ThreatIcon } from '@/features/threats/ThreatIcon';
import { rangeLabel } from '@/lib/calendar';
import { useUiMode } from '@/hooks/useUiMode';
import { formatOverviewRelativeMYT } from '@/lib/dateTime';
import { cn, EMPTY_VALUE } from '@/lib/utils';
import { opensOwnPage, type OverviewEvents } from '../useOverviewEvents';
import { PanelHeader } from './PanelHeader';

type AttentionTab = 'events' | 'devices';
export type AttentionOrder = 'urgent' | 'newest';

/** What the list shows. The page owns it, because a click on a marker changes it. */
export interface AttentionList {
  /** Each row is one event, or the same alert of one camera many times. */
  rows: FalconEvent[][];
  /** The rows are the events of one marker or one repeated alert, not the full list. */
  isListed: boolean;
  order: AttentionOrder;
  onOrderChange: (order: AttentionOrder) => void;
  onOpenList: (ids: string[]) => void;
  onClearListed: () => void;
}

const ORDERS = [
  { value: 'urgent', label: 'Most urgent' },
  { value: 'newest', label: 'Newest' },
] as const;

/** One record of the list: its icon, what it is and when, then where and its badge. */
function Row({ icon, title, time, detail, badge, selected, onOpen }: { icon: ReactNode; title: string; time: string; detail: ReactNode; badge: ReactNode; selected: boolean; onOpen: () => void }) {
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        aria-current={selected || undefined}
        className={cn('flex w-full cursor-pointer items-center gap-3 px-3.5 py-2.5 text-left text-xs transition-colors focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary', selected ? 'bg-status-info-tint' : 'hover:bg-muted')}
      >
        <span className="flex size-8 shrink-0 items-center justify-center rounded-md border border-border bg-muted text-foreground">{icon}</span>
        <span className="min-w-0 flex-1 space-y-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className="truncate font-semibold text-foreground" title={title}>
              {title}
            </span>
            <span className="shrink-0 text-muted-foreground">{time}</span>
          </span>
          <span className="flex items-center justify-between gap-2">
            <span className="truncate text-muted-foreground">{detail}</span>
            {badge}
          </span>
        </span>
        <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
      </button>
    </li>
  );
}

function Empty({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 p-6 text-center text-xs text-muted-foreground">
      {icon}
      {children}
    </div>
  );
}

function EventRow({ events, onOpenList }: { events: FalconEvent[]; onOpenList: (ids: string[]) => void }) {
  const { selectEntity, selectedEntity } = useOverview();
  const navigate = useNavigate();
  const [event] = events;
  const level = effectivePriority(event);
  const repeats = events.length > 1;
  const open = () => {
    if (repeats) onOpenList(events.map((item) => item.id));
    else if (opensOwnPage(event)) navigate(`/events/${event.uuid ?? event.id}`);
    else selectEntity('event', event.id, { fly: true, source: 'panel' });
  };
  return (
    <Row
      icon={
        <>
          <ThreatIcon threatId={event.threatId!} className="size-4" />
          <span className="sr-only">{threatById(event.threatId!).name}</span>
        </>
      }
      title={event.type}
      time={formatOverviewRelativeMYT(event.captured)}
      detail={
        <>
          <span className="font-mono">{repeats ? event.device : event.id}</span>
          {repeats ? <span className="font-semibold text-foreground"> · {events.length.toLocaleString('en-US')} events</span> : ` · ${event.device ?? 'Manual report'}`}
        </>
      }
      badge={level ? <PriorityBadge priority={level} showIcon={false} /> : <span className="shrink-0 text-muted-foreground">Not rated</span>}
      selected={events.some((item) => item.id === selectedEntity?.id)}
      onOpen={open}
    />
  );
}

/** The first rows of a list, with more on request. */
function EventRows({ label, rows, onOpenList }: { label: string; rows: FalconEvent[][]; onOpenList: (ids: string[]) => void }) {
  const { isTablet } = useUiMode();
  const [count, setCount] = useState(ATTENTION_PAGE_SIZE);
  return (
    <>
      <ul className="divide-y divide-border" aria-label={label}>
        {rows.slice(0, count).map((events) => (
          <EventRow key={events[0].id} events={events} onOpenList={onOpenList} />
        ))}
      </ul>
      {rows.length > count && (
        <div className="border-t border-border p-2">
          <Button variant="ghost" className={cn('w-full text-xs', isTablet ? 'h-11' : 'h-8')} onClick={() => setCount(count + ATTENTION_PAGE_SIZE)}>
            Show {Math.min(ATTENTION_PAGE_SIZE, rows.length - count)} more
          </Button>
        </div>
      )}
    </>
  );
}

/** The text all of the events share, or null. */
const sameType = (events: readonly FalconEvent[]) => (events.length > 1 && events.every((event) => event.type === events[0].type) ? events[0].type : null);

/** The events of one marker or one repeated alert, all of them, with the way back to the full list. */
function ListedEvents({ list, feed }: { list: AttentionList; feed: OverviewEvents }) {
  const { isTablet } = useUiMode();
  const { closePopup, timeMode } = useOverview();
  const navigate = useNavigate();
  const events = list.rows.flat();
  // A keyboard or screen reader user lands on the list that the marker opened.
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => titleRef.current?.focus(), []);
  const count = events.length.toLocaleString('en-US');
  const threatId = events[0].threatId!;
  const camera = timeMode === 'Waiting' ? onlyCameraOf(events, feed.shown) : null;
  const button = cn('w-full gap-1.5 text-xs', isTablet ? 'h-11' : 'h-8');
  return (
    <>
      <div className="shrink-0 border-b border-border px-3.5 pb-3">
        <button
          type="button"
          onClick={() => {
            closePopup();
            list.onClearListed();
          }}
          className={cn('-ml-1 flex cursor-pointer items-center gap-1 rounded-md pr-2 text-xs font-medium text-link hover:text-link-hover focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary', isTablet ? 'min-h-11' : 'min-h-7')}
        >
          <ChevronLeft className="size-3.5" />
          All events
        </button>
        <div className="mt-1 flex items-center gap-2">
          <ThreatIcon threatId={threatId} className="size-4 shrink-0" />
          <h3 ref={titleRef} tabIndex={-1} className="truncate outline-hidden text-sm font-semibold text-foreground">{threatById(threatId).name}</h3>
          <span className="rounded-full bg-muted px-1.5 font-mono text-xs font-semibold tabular-nums">{count}</span>
        </div>
        <p className="mt-0.5 text-xs text-muted-foreground">{[sameType(events), raisedBy(events)].filter(Boolean).join(' · ')}</p>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <EventRows label={`${count} listed events`} rows={list.rows} onOpenList={list.onOpenList} />
      </div>
      {camera && (
        <div className="shrink-0 border-t border-border p-2">
          <Button variant="outline" className={button} onClick={() => navigate(`${threatPath(threatId, 'analysis', 'events')}?ack=pending&device=${encodeURIComponent(camera)}`)}>
            View all {count} in the event inbox
            <ArrowRight className="size-3.5" />
          </Button>
        </div>
      )}
    </>
  );
}

/**
 * Needs attention: the same events as the map, the most urgent first, and the cameras that are not
 * online. The same alert of one camera is one row with a number. A click on that row, or on a marker with a
 * number, lists its events in place of the full list.
 */
export function NeedsAttentionPanel({ feed, list, onClose }: { feed: OverviewEvents; list: AttentionList; onClose: () => void }) {
  const { selectEntity, selectedEntity, closePopup, summaryFilter, setSummaryFilter, showAllThreats, timeMode, historyRange } = useOverview();
  const { isTablet } = useUiMode();
  const navigate = useNavigate();
  const [tab, setTab] = useState<AttentionTab>(summaryFilter === 'attention' ? 'devices' : 'events');
  const [shownFilter, setShownFilter] = useState(summaryFilter);
  if (summaryFilter !== shownFilter) {
    setShownFilter(summaryFilter);
    setTab(summaryFilter === 'attention' ? 'devices' : 'events');
  }
  const now = timeMode === 'Waiting';
  const on = feed.threats.filter((item) => item.on);
  // One threat on: its own list. Otherwise the inbox with every threat.
  const allEvents = `${on.length === 1 ? threatPath(on[0].threat.id, 'analysis', 'events') : '/events'}?ack=pending`;
  const title = now ? 'Needs attention' : historyRange ? `History, ${rangeLabel(historyRange)}` : 'History';
  const total = feed.needsDates ? EMPTY_VALUE : feed.shown.length.toLocaleString('en-US');
  const tabs = [
    { key: 'events' as const, label: 'Events', count: total, href: now ? allEvents : null, all: 'View all events' },
    { key: 'devices' as const, label: 'Cameras', count: String(attentionDevices.length), href: '/assets/inventory', all: 'View all devices' },
  ];
  const active = tabs.find((item) => item.key === tab)!;

  let body: ReactNode;
  if (tab === 'devices') {
    body = attentionDevices.length ? (
      <ul className="divide-y divide-border">
        {attentionDevices.map((device) => (
          <Row
            key={device.id}
            icon={<Router className="size-4" strokeWidth={1.5} />}
            title={device.alias ?? device.id}
            time={formatOverviewRelativeMYT(device.lastContactAt)}
            detail={<span className="font-mono">{device.id}</span>}
            badge={<StatusBadge status={device.status} label={device.connectivity} showIcon={false} />}
            selected={selectedEntity?.id === device.id}
            onOpen={() => selectEntity('device', device.id, { fly: true, source: 'panel' })}
          />
        ))}
      </ul>
    ) : (
      <Empty icon={<CheckCircle className="size-5" />}>Every camera is online.</Empty>
    );
  } else if (feed.needsDates) {
    body = <Empty icon={<CalendarDays className="size-5" />}>Pick dates to see the events of that time.</Empty>;
  } else if (feed.threats.length > 0 && on.length === 0) {
    body = (
      <Empty icon={<EyeOff className="size-5" />}>
        All threats are off.
        <Button variant="outline" onClick={showAllThreats} className={isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs'}>
          Show all
        </Button>
      </Empty>
    );
  } else if (feed.shown.length === 0) {
    body = <Empty icon={<CheckCircle className="size-5" />}>{now ? 'Nothing is waiting.' : 'No events in these dates.'}</Empty>;
  } else {
    body = (
      <>
        <div className="border-b border-border px-3.5 py-2">
          <SegmentedRadio label="Order of the events" options={ORDERS} value={list.order} onChange={list.onOrderChange} className="*:flex-1" />
        </div>
        <EventRows key={list.order} label="Events" rows={list.rows} onOpenList={list.onOpenList} />
      </>
    );
  }

  if (list.isListed) {
    const events = list.rows.flat();
    return (
      <div id="needs-attention-panel" className="flex max-h-full min-h-0 flex-col text-foreground" data-testid="needs-attention-panel">
        <PanelHeader title={title} onClose={onClose} />
        <ListedEvents key={[events[0].threatId, sameType(events), raisedBy(events)].join('|')} list={list} feed={feed} />
      </div>
    );
  }

  return (
    <div id="needs-attention-panel" className="flex max-h-full min-h-0 flex-col text-foreground" data-testid="needs-attention-panel">
      <PanelHeader title={title} onClose={onClose} />
      <div role="tablist" aria-label="Needs attention" className="flex shrink-0 gap-1 border-b border-border px-3.5">
        {tabs.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={tab === item.key}
            onClick={() => {
              if (tab === item.key) return;
              closePopup();
              setSummaryFilter(item.key === 'devices' ? 'attention' : null);
            }}
            className={cn(
              'relative flex cursor-pointer items-center gap-1.5 px-2 text-xs font-semibold focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary',
              isTablet ? 'min-h-11' : 'min-h-9',
              tab === item.key ? 'text-foreground after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-ring' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {item.label}
            <span className="rounded-full bg-muted px-1.5 font-mono tabular-nums">{item.count}</span>
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto" role="tabpanel" aria-label={active.label}>
        {body}
      </div>
      {/* The inbox cannot be filtered by picked dates, so History has no link: every event is in the list above. */}
      {active.href && (
        <div className="shrink-0 border-t border-border p-2">
          <Button variant="outline" className={cn('w-full gap-1.5 text-xs', isTablet ? 'h-11' : 'h-8')} onClick={() => navigate(active.href!)}>
            {active.all}
            <ArrowRight className="size-3.5" />
          </Button>
        </div>
      )}
    </div>
  );
}
