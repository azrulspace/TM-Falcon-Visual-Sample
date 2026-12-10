import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { RelativeTime } from '@/components/common/RelativeTime';
import { Button } from '@/components/ui/button';
import { ROW_STATIC, TD, TH } from '@/features/threats/tabs/table';
import { ThreatEmptyState } from '@/features/threats/ThreatEmptyState';
import { ThreatPageBar } from '@/features/threats/ThreatPageBar';
import { threatPath } from '@/features/threats/rules';
import type { ThreatDefinition } from '@/features/threats/types';
import { useUiMode } from '@/hooks/useUiMode';
import { formatAbsoluteMYT } from '@/lib/dateTime';
import { cn } from '@/lib/utils';
import { actionHistory } from './history';
import type { InstallationRequest, WorkflowItem } from './types';

const FILTERS = [
  { value: 'all', label: 'All actions' },
  { value: 'request', label: 'Installation' },
  { value: 'work', label: 'Inspections and maintenance' },
] as const;

const PAGE_SIZE = 20;

/** Preventive action history: every step on requests and work items, newest first, with who did it. */
export function ActionHistoryPage({ threat, requests, workflow, description }: { threat: ThreatDefinition; requests: InstallationRequest[]; workflow: WorkflowItem[]; description: string }) {
  const { isTablet } = useUiMode();
  const [params, setParams] = useSearchParams();
  const [limit, setLimit] = useState(PAGE_SIZE);
  const filter = FILTERS.find((item) => item.value === params.get('type'))?.value ?? 'all';
  const entries = actionHistory(requests, workflow);
  const shown = entries.filter((entry) => filter === 'all' || entry.recordType === filter);

  if (!entries.length) return <ThreatEmptyState title="No actions yet" message="Steps taken on requests and work items appear here." />;

  return (
    <div className="flex flex-col gap-4">
      <ThreatPageBar description={description} meta={`${shown.length} ${shown.length === 1 ? 'action' : 'actions'}.`} />
      <div role="group" aria-label="Action type" className="flex w-fit max-w-full items-center gap-1 overflow-x-auto rounded-lg border border-border bg-muted p-0.5 no-scrollbar">
        {FILTERS.map((item) => (
          <button
            key={item.value}
            type="button"
            aria-pressed={filter === item.value}
            onClick={() => {
              const next = new URLSearchParams(params);
              if (item.value === 'all') next.delete('type');
              else next.set('type', item.value);
              setParams(next, { replace: true });
              setLimit(PAGE_SIZE);
            }}
            className={cn(
              'whitespace-nowrap rounded-md font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary',
              isTablet ? 'h-11 px-4 text-sm' : 'h-7 px-2.5 text-xs',
              filter === item.value ? 'bg-card font-semibold text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] border-collapse text-xs">
            <thead className="border-b border-border bg-muted">
              <tr>
                <th className={TH}>When</th>
                <th className={TH}>Action</th>
                <th className={TH}>Record</th>
                <th className={TH}>Cable span or work</th>
                <th className={TH}>By</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {shown.slice(0, limit).map((entry) => (
                <tr key={entry.key} className={ROW_STATIC}>
                  <td className={TD}>
                    <span className="flex flex-col">
                      <span className="text-foreground">
                        <RelativeTime date={entry.at} showTooltip={false} />
                      </span>
                      <span className="text-muted-foreground">{formatAbsoluteMYT(entry.at)}</span>
                    </span>
                  </td>
                  <td className={TD}>
                    <span className="flex flex-col">
                      <span className="text-foreground">{entry.action}</span>
                      {entry.note && <span className="text-muted-foreground">{entry.note}</span>}
                    </span>
                  </td>
                  <td className={TD}>
                    <Link
                      to={entry.recordType === 'request' ? `${threatPath(threat.id, 'preventive', 'requests')}?request=${entry.recordId}` : threatPath(threat.id, 'preventive', 'workflow')}
                      className="font-mono font-semibold text-link hover:underline"
                    >
                      {entry.recordId}
                    </Link>
                  </td>
                  <td className="max-w-96 truncate px-4 py-2 text-foreground" title={entry.subject}>
                    {entry.subject}
                  </td>
                  <td className={`${TD} text-muted-foreground`}>{entry.by.replace(' (sample)', '')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {shown.length > limit && (
        <Button variant="outline" onClick={() => setLimit(limit + PAGE_SIZE)} className={cn('w-fit self-center', isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs')}>
          Show more
        </Button>
      )}
    </div>
  );
}
