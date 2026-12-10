import { useMemo } from 'react';
import { Cable, Footprints, PawPrint, Users } from 'lucide-react';
import type { FalconEvent } from '@/data/events';
import { EMPTY_VALUE } from '@/lib/utils';
import { behaviourSummary } from '../animalAnalysis';
import { THREAT_MESSAGES } from '../config';
import { ThreatEmptyState } from '../ThreatEmptyState';
import { ThreatPageBar } from '../ThreatPageBar';
import { Bars, StatStrip } from './charts';
import { ObservedChip } from './ObservedChip';
import { Section } from './Section';
import { ROW_STATIC, TD, TH } from './table';

/**
 * Behaviour page: animal behaviour, population and group size observations, and cable
 * interaction. Behaviour is read from the event activity and group size from the camera count.
 */
export function BehaviourTab({ events, description }: { events: FalconEvent[]; description: string }) {
  const data = useMemo(() => behaviourSummary(events), [events]);
  if (!events.length) return <ThreatEmptyState title="No observed behaviour" message={THREAT_MESSAGES.noEvents} />;
  const touched = data.interactions[0].count;

  return (
    <div className="flex flex-col gap-4">
      <ThreatPageBar description={description} meta="Read from the event activity and the camera count; check the snapshot to confirm." actions={<ObservedChip />} />

      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
        <StatStrip
          items={[
            { label: 'Events observed', value: data.total },
            { label: 'Largest group seen', value: data.largestGroup ?? EMPTY_VALUE },
            { label: 'Average group size', value: data.averageGroup === null ? EMPTY_VALUE : data.averageGroup.toFixed(1) },
            { label: 'Events with cable contact', value: touched },
          ]}
        />
      </div>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2 2xl:grid-cols-4">
        <Section title="Behaviour" icon={Footprints}>
          <Bars rows={data.behaviours} />
        </Section>
        <Section title="Animals" icon={PawPrint}>
          <Bars rows={data.species} />
        </Section>
        <Section title="Group size" icon={Users} meta={<span className="text-xs text-muted-foreground">{data.counted} counted</span>}>
          <Bars rows={data.groups} />
        </Section>
        <Section title="Cable interaction" icon={Cable}>
          <Bars rows={data.interactions} />
        </Section>
      </div>

      <Section title="Cable interaction by camera" icon={Cable}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] border-collapse text-xs">
            <thead className="border-b border-border bg-muted">
              <tr>
                <th className={TH}>Camera</th>
                <th className={`${TH} text-right`}>Events</th>
                <th className={`${TH} text-right`}>Touched the cable</th>
                <th className={`${TH} text-right`}>Approached the cable</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data.byDevice.map((row) => (
                <tr key={row.device} className={ROW_STATIC}>
                  <td className={`${TD} font-mono text-foreground`}>{row.device}</td>
                  <td className={`${TD} text-right tabular-nums text-foreground`}>{row.total}</td>
                  <td className={`${TD} text-right tabular-nums text-foreground`}>{row.touched}</td>
                  <td className={`${TD} text-right tabular-nums text-foreground`}>{row.approached}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
    </div>
  );
}
