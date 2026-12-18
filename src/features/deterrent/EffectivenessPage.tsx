import { useState } from 'react';
import { Eye, Plus } from 'lucide-react';
import type { FalconEvent } from '@/data/events';
import { ActionButton } from '@/features/threats/ActionButton';
import { THREAT_MESSAGES } from '@/features/threats/config';
import { StatStrip } from '@/features/threats/tabs/charts';
import { Section } from '@/features/threats/tabs/Section';
import { ThreatPageBar } from '@/features/threats/ThreatPageBar';
import type { UserRole } from '@/lib/permissions';
import { EMPTY_VALUE } from '@/lib/utils';
import { ObservationDialog } from './dialogs';
import { ObservationTable } from './ObservationTable';
import { deterrentBlocked } from './RollerInventoryPage';
import { crossingSummary } from './rules';
import { useDeterrent, useRollers } from './store';

/** Roller effectiveness from recorded observations. It reports what was seen and claims no cause. */
export function EffectivenessPage({ events, role, description }: { events: FalconEvent[]; role: UserRole; description: string }) {
  const rollers = useRollers();
  const { observations } = useDeterrent();
  const [open, setOpen] = useState(false);
  const blocked = deterrentBlocked(role) ?? (rollers.length ? undefined : THREAT_MESSAGES.noRollers);
  const total = crossingSummary(observations);

  return (
    <div className="flex flex-col gap-4">
      <ThreatPageBar
        description={description}
        meta="Based on recorded observations only, so a small count says little."
        actions={<ActionButton label="Record observation" icon={Plus} disabledReason={blocked} onClick={() => setOpen(true)} />}
      />
      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
        <StatStrip
          items={[
            { label: 'Observations', value: total.total },
            { label: 'Successful', value: total.successful },
            { label: 'Unsuccessful', value: total.unsuccessful },
            { label: 'Success rate', value: total.successRate === null ? EMPTY_VALUE : `${total.successRate}%` },
          ]}
        />
      </div>
      <Section title="Crossing observations" icon={Eye} meta={<span className="text-xs tabular-nums text-muted-foreground">{`${observations.length} ${observations.length === 1 ? 'observation' : 'observations'}`}</span>}>
        <ObservationTable observations={observations} rollers={rollers} framed={false} />
      </Section>
      <ObservationDialog open={open} onOpenChange={setOpen} rollers={rollers} rollerKey={null} events={events} />
    </div>
  );
}
