import type { ReactNode } from 'react';

/** One row above the tabs of a threat grouped by the work of an operator: its name and the main action. The tabs say the rest. */
export function ThreatCompactHeader({ name, action }: { name: string; action?: ReactNode }) {
  return (
    <header className="-mb-4 flex min-h-11 items-center justify-between gap-4">
      <h1 className="text-2xl font-semibold tracking-tight text-foreground">{name}</h1>
      {action}
    </header>
  );
}
