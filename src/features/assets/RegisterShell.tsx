import { useEffect, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { PrototypeNotice } from '@/components/common/PrototypeNotice';
import { TabNav } from '@/components/common/TabNav';
import { REGISTER_TABS, type RegisterTab } from './paths';
import { assetsPreview } from './store';

export function Breadcrumbs({ items, root = true }: { items: Array<{ label: string; to?: string }>; /** False starts at the first item, without the Falcon link. */ root?: boolean }) {
  return (
    <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-muted-foreground">
      {root && (
        <Link to="/overview" className="rounded transition-colors hover:text-foreground focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary">
          Falcon
        </Link>
      )}
      {items.map((item, index) => (
        <span key={item.label} className="flex items-center gap-1.5">
          {(root || index > 0) && <ChevronRight className="size-3" aria-hidden="true" />}
          {item.to ? (
            <Link to={item.to} className="rounded transition-colors hover:text-foreground focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary">
              {item.label}
            </Link>
          ) : (
            <span aria-current="page" className="font-semibold text-foreground">
              {item.label}
            </span>
          )}
        </span>
      ))}
    </nav>
  );
}

/** Header, tab bar and intro shared by the six tabs of the Assets page. */
export function RegisterShell({ tab, intro, action, writes = true, children }: { tab: RegisterTab; intro: string; action?: ReactNode; writes?: boolean; children: ReactNode }) {
  const title = REGISTER_TABS.find((item) => item.key === tab)!.title;
  useEffect(() => {
    document.title = `${title} | Falcon`;
  }, [title]);
  return (
    <div className="mx-auto w-full max-w-[1600px] pb-16">
      <div className="mb-3 flex flex-col gap-2">
        <Breadcrumbs items={tab === 'asset' ? [{ label: title }] : [{ label: 'Assets', to: '/assets' }, { label: title }]} />
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">{title}</h1>
          {writes && <PrototypeNotice available={assetsPreview} />}
        </div>
      </div>
      <TabNav label="Assets sections" tabs={REGISTER_TABS} activeKey={tab} />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-3xl text-xs text-muted-foreground">{intro}</p>
        {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
      </div>
      {children}
    </div>
  );
}
