import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

export interface TabNavItem<K extends string = string> {
  key: K;
  label: string;
  route: string;
  count?: number;
  /** Open work in words, for example "2 open". */
  badge?: string;
  icon?: ReactNode;
  /** A tab that exists in the structure but cannot be opened yet. `hint` says why. */
  disabled?: boolean;
  hint?: string;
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
          if (tab.disabled) {
            return (
              <Tooltip key={tab.key}>
                <TooltipTrigger
                  render={
                    <span className="inline-flex">
                      <button
                        type="button"
                        role="tab"
                        aria-selected={false}
                        aria-disabled="true"
                        disabled
                        className={cn('flex cursor-not-allowed items-center gap-2 whitespace-nowrap border-b-2 border-transparent text-muted-foreground opacity-50', isTablet ? 'px-4 py-3 text-sm min-h-[44px]' : 'px-3.5 py-2.5 text-xs font-medium')}
                      >
                        {tab.icon}
                        <span>{tab.label}</span>
                      </button>
                    </span>
                  }
                />
                {tab.hint && <TooltipContent className="text-xs">{tab.hint}</TooltipContent>}
              </Tooltip>
            );
          }
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => navigate(tab.route)}
              className={cn(
                'flex items-center gap-2 border-b-2 transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary',
                isTablet ? 'px-4 py-3 text-sm min-h-[44px]' : 'px-3.5 py-2.5 text-xs font-medium',
                isActive ? 'border-ring text-primary font-semibold' : 'border-transparent text-muted-foreground hover:text-foreground hover:border-border',
              )}
            >
              {tab.icon}
              <span>{tab.label}</span>
              {tab.count !== undefined && (
                <span className={cn('text-[10px] px-1.5 py-0.2 rounded-full tabular-nums font-mono', isActive ? 'bg-primary/15 text-primary font-bold' : 'bg-muted text-muted-foreground')}>
                  {tab.count}
                </span>
              )}
              {tab.badge && <span className="rounded-md bg-muted px-1.5 font-mono text-xs font-medium tabular-nums text-muted-foreground">{tab.badge}</span>}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
