import { useEffect, useState } from 'react';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';

/** The parts of History and patterns, in page order. Each id is on the heading of its part. */
export const HISTORY_SECTIONS = [
  { id: 'summary', label: 'Summary' },
  { id: 'when', label: 'When' },
  { id: 'restore', label: 'Restoration' },
  { id: 'where', label: 'Where' },
  { id: 'findings', label: 'Findings' },
] as const;

/**
 * Stays at the top while the page scrolls: jumps to a part of the page, and keeps the place and
 * years of the filter in view, so no figure is read without knowing what it covers.
 */
export function SectionNav({ place, years, tickets }: { place: string; years: string; tickets: number }) {
  const { isTablet } = useUiMode();
  const [current, setCurrent] = useState<string>(HISTORY_SECTIONS[0].id);
  useEffect(() => {
    const scroller = document.querySelector('main');
    if (!scroller) return;
    const update = () => {
      const line = scroller.getBoundingClientRect().top + 120;
      const passed = HISTORY_SECTIONS.filter((section) => (document.getElementById(section.id)?.getBoundingClientRect().top ?? Infinity) <= line);
      const atEnd = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 2;
      setCurrent((atEnd ? HISTORY_SECTIONS.at(-1) : passed.at(-1))?.id ?? HISTORY_SECTIONS[0].id);
    };
    update();
    scroller.addEventListener('scroll', update, { passive: true });
    return () => scroller.removeEventListener('scroll', update);
  }, []);
  const go = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  return (
    <div className="sticky -top-4 z-20 -my-2 bg-background py-2 lg:-top-6">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-xl border border-border bg-card p-1 pr-3 shadow-xs">
        <nav aria-label="Parts of this page" className="flex max-w-full items-center gap-0.5 overflow-x-auto no-scrollbar">
          {HISTORY_SECTIONS.map((section) => (
            <button
              key={section.id}
              type="button"
              aria-current={current === section.id ? 'location' : undefined}
              onClick={() => go(section.id)}
              className={cn('whitespace-nowrap rounded-lg font-medium transition-colors focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary', isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs', current === section.id ? 'bg-segment-active text-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground')}
            >
              {section.label}
            </button>
          ))}
        </nav>
        <p role="status" aria-live="polite" className={cn('flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground', isTablet && 'px-2 pb-1')}>
          Showing <span className="truncate font-semibold text-foreground">{place}</span> · <span className="font-semibold text-foreground">{years.replace('–', ' and ')}</span> · <span className="whitespace-nowrap tabular-nums">{tickets.toLocaleString('en-US')} tickets</span>
        </p>
      </div>
    </div>
  );
}
