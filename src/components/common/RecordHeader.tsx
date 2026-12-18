import { useEffect, type ReactNode } from 'react';
import { Breadcrumbs } from '@/features/assets/RegisterShell';

/** Head of a record page: breadcrumb, title, an optional line of badges and the page actions. */
export function RecordHeader({ title, documentTitle, crumbs, badges, actions }: { title: string; /** The browser tab name when it differs from the title. */ documentTitle?: string; crumbs: Array<{ label: string; to?: string }>; badges?: ReactNode; actions?: ReactNode }) {
  const tab = documentTitle ?? title;
  useEffect(() => {
    document.title = `${tab} - FALCON`;
  }, [tab]);
  return (
    <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0 space-y-2">
        <Breadcrumbs root={false} items={crumbs} />
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">{title}</h1>
        {badges && <div className="flex flex-wrap items-center gap-2">{badges}</div>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}
