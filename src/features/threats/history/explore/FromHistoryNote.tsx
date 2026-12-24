import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Info } from 'lucide-react';
import { buttonVariants } from '@/components/ui/button';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';
import { threatPath } from '../../rules';
import { filterChips, parseHistory } from './query';

/** The map holds TPG only; these are the exchanges it can draw. */
const MAPPED = new Set(['TPG']);

/**
 * Hotspots opened from History and patterns: says which carried filters the map can show and
 * which it cannot yet, and leads back to History with the same view plus what was picked here.
 */
export function FromHistoryNote({ pickedTicketZone }: { pickedTicketZone: boolean }) {
  const { isTablet } = useUiMode();
  const [params] = useSearchParams();
  if (params.get('via') !== 'history') return null;
  const { query } = parseHistory(params);
  const chips = filterChips(query.filters);
  const drawn = query.filters.exchange && MAPPED.has(query.filters.exchange);
  const notShown = chips.filter((chip) => !(drawn && (chip.id === 'state' || chip.id === 'exchange')));
  const elements = params.get('elements');
  // Back with every setting that came along (measure, breakdown, comparison, filters), and the place picked here.
  const back = new URLSearchParams(params);
  back.delete('via');
  back.delete('elements');
  if (pickedTicketZone) {
    for (const key of ['state', 'cable', 'cab']) back.delete(key);
    back.set('exchange', 'TPG');
  }
  return (
    <section aria-label="Carried over from History and patterns" className="flex flex-wrap items-center gap-3 rounded-lg border border-status-info-border bg-status-info-tint px-3 py-2.5 text-xs">
      <Info aria-hidden="true" className="size-4 shrink-0 text-status-info" />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="font-semibold text-foreground">Opened from History and patterns{elements ? `, cable ${elements}` : ''}</p>
        <p className="text-muted-foreground">
          {drawn ? `The map shows ${query.filters.exchange}. ` : 'The map holds TPG tickets and camera events only, so this place is not drawn yet. '}
          {notShown.length ? `Carried over, not shown on this map yet: ${notShown.map((chip) => chip.label).join(', ')}. ` : ''}
          They come back with you.
        </p>
      </div>
      <Link to={`${threatPath('animal', 'analysis', 'history')}?${back.toString()}`} state={{ keepMine: true }} className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'gap-1.5', isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs')}>
        <ArrowLeft className="size-3.5" />
        Analyse in History{pickedTicketZone ? ' (TPG)' : ''}
      </Link>
    </section>
  );
}
