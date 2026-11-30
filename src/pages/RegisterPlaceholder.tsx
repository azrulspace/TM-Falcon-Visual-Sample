import { Construction } from 'lucide-react';
import { TableEmpty } from '@/components/common/TableParts';
import type { RegisterTab } from '@/features/assets/paths';
import { RegisterShell } from '@/features/assets/RegisterShell';

/** A tab that is not built yet. */
export default function RegisterPlaceholder({ tab }: { tab: RegisterTab }) {
  return (
    <RegisterShell tab={tab} intro="This section is being built." writes={false}>
      <div className="rounded-xl border border-border bg-card">
        <TableEmpty icon={<Construction className="size-5" />} title="Not available yet" />
      </div>
    </RegisterShell>
  );
}
