import { Link } from 'react-router-dom';
import { AlertCircle, Briefcase, ChevronRight, Radio, ShieldAlert } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ThreatDefinition, ThreatFunction } from './types';
import { ThreatIcon } from './ThreatIcon';

export interface ThreatSummary {
  notAcknowledged: number;
  highRisk: number;
  openCases: number;
  devicesOnline: number;
  devicesTotal: number;
}

interface Cell {
  key: string;
  label: string;
  value: string;
  to: string;
  requires: ThreatFunction;
  icon: typeof AlertCircle;
  iconClass: string;
}

/**
 * Header of a threat page: breadcrumb, icon, title, one line purpose and a summary strip that
 * stays visible on every tab. Each cell opens the matching tab, already filtered.
 */
export function ThreatPageHeader({ threat, summary, allowed }: { threat: ThreatDefinition; summary: ThreatSummary; allowed: (fn: ThreatFunction) => boolean }) {
  const base = `/threats/${threat.id}`;
  const cells: Cell[] = [
    { key: 'pending', label: 'Not acknowledged', value: String(summary.notAcknowledged), to: `${base}/events?ack=pending`, requires: 'events.view', icon: AlertCircle, iconClass: 'text-status-warning' },
    { key: 'high', label: 'High risk', value: String(summary.highRisk), to: `${base}/events?risk=high`, requires: 'events.view', icon: ShieldAlert, iconClass: 'text-severity-critical' },
    { key: 'cases', label: 'Open cases', value: String(summary.openCases), to: `${base}/cases`, requires: 'cases.view', icon: Briefcase, iconClass: 'text-status-info' },
    { key: 'devices', label: 'Devices online', value: `${summary.devicesOnline} of ${summary.devicesTotal}`, to: `${base}/devices`, requires: 'devices.view', icon: Radio, iconClass: 'text-status-online' },
  ];
  const visible = cells.filter((cell) => allowed(cell.requires));

  return (
    <header className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <Link to="/overview" className="transition-colors hover:text-foreground">
            Falcon
          </Link>
          <ChevronRight className="size-3" />
          <span>Threats</span>
          <ChevronRight className="size-3" />
          <span className="font-semibold text-foreground">{threat.name}</span>
        </nav>
        <div className="flex items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-primary">
            <ThreatIcon threatId={threat.id} className="size-5" />
          </span>
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">{threat.name}</h1>
            <p className="mt-0.5 text-xs text-muted-foreground">{threat.description}</p>
          </div>
        </div>
      </div>

      {visible.length > 0 && (
        <div className={cn('grid grid-cols-2 divide-border overflow-hidden rounded-xl border border-border bg-card shadow-xs', visible.length > 2 ? 'lg:grid-cols-4 lg:divide-x' : 'divide-x')}>
          {visible.map((cell) => (
            <Link
              key={cell.key}
              to={cell.to}
              className="group flex min-h-[72px] flex-col justify-center gap-1 border-border px-4 py-3 transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary max-lg:[&:nth-child(n+3)]:border-t max-lg:[&:nth-child(even)]:border-l"
            >
              <span className="flex items-center justify-between text-xs text-muted-foreground group-hover:text-foreground">
                {cell.label}
                <cell.icon className={cn('size-4 shrink-0', cell.iconClass)} strokeWidth={1.5} />
              </span>
              <span className="text-2xl font-bold tabular-nums text-foreground">{cell.value}</span>
            </Link>
          ))}
        </div>
      )}
    </header>
  );
}
