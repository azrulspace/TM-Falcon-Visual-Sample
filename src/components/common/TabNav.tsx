import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';

export interface TabNavItem<K extends string = string> {
  key: K;
  label: string;
  route: string;
  count?: number;
  icon?: ReactNode;
}

/** Underlined module tabs under a page header. Each tab is its own route. */
export function TabNav<K extends string>({ label, tabs, activeKey }: { label: string; tabs: TabNavItem<K>[]; activeKey: K }) {
  const navigate = useNavigate();
  const { isTablet } = useUiMode();
  return (
    <div className="border-b border-border mb-4 select-none">
      <nav role="tablist" aria-label={label} className="flex items-center gap-1 sm:gap-2 overflow-x-auto no-scrollbar -mb-px">
        {tabs.map((tab) => {
          const isActive = activeKey === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => navigate(tab.route)}
              className={cn(
                'flex items-center gap-2 border-b-2 transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary',
                isTablet ? 'px-4 py-3 text-sm min-h-[44px]' : 'px-3.5 py-2.5 text-xs font-medium',
                isActive ? 'border-primary text-primary font-semibold' : 'border-transparent text-muted-foreground hover:text-foreground hover:border-border',
              )}
            >
              {tab.icon}
              <span>{tab.label}</span>
              {tab.count !== undefined && (
                <span className={cn('text-[10px] px-1.5 py-0.2 rounded-full tabular-nums font-mono', isActive ? 'bg-primary/15 text-primary font-bold' : 'bg-muted text-muted-foreground')}>
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
