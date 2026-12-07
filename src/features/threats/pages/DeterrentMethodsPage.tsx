import { ShieldCheck } from 'lucide-react';
import { THREAT_MESSAGES } from '../config';
import { ThreatEmptyState } from '../ThreatEmptyState';
import { ThreatPageBar } from '../ThreatPageBar';
import type { ThreatDefinition } from '../types';

/**
 * Deterrent methods (Theft and vandalism). No deterrent records exist for this threat yet, and it
 * has no installation records by design, so the page states what it will hold.
 */
export function DeterrentMethodsPage({ threat, description }: { threat: ThreatDefinition; description: string }) {
  return (
    <div className="flex flex-col gap-4">
      <ThreatPageBar description={description} />
      <ThreatEmptyState title="No deterrent methods yet" message={THREAT_MESSAGES.noMethods} />
      <div className="flex items-start gap-2 rounded-xl border border-border bg-card px-4 py-3 text-xs text-muted-foreground shadow-xs">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" strokeWidth={1.5} />
        <p>
          This page will list the deterrents in place for {threat.name.toLowerCase()}, such as sirens, lights or anti climb guards, once their records are defined. Unlike Animal and rodent, it has no installation records.
        </p>
      </div>
    </div>
  );
}
