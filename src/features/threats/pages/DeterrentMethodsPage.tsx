import { ShieldCheck } from 'lucide-react';
import { THREAT_MESSAGES } from '../config';
import { ThreatEmptyState } from '../ThreatEmptyState';
import { ThreatPageBar } from '../ThreatPageBar';
import type { ThreatDefinition } from '../types';

/**
 * Deterrent methods (Theft and vandalism). The structure gives this section no pages and no
 * installation records, and no deterrent records exist yet, so the page states what it will hold.
 */
export function DeterrentMethodsPage({ threat, description }: { threat: ThreatDefinition; description: string }) {
  return (
    <div className="flex flex-col gap-4">
      <ThreatPageBar description={description} />
      <ThreatEmptyState icon={ShieldCheck} title={`No deterrent methods for ${threat.name.toLowerCase()} yet`} message={THREAT_MESSAGES.noMethods} />
    </div>
  );
}
