import { useMemo, useState } from 'react';
import type { RollerRow } from '@/features/deterrent/types';
import { ChoiceRow, FieldSearch } from './parts';
import { placeName } from './place';

const ROWS = 6;

/** Picks a roller of the site by its code, with the place people know it by. A blocked roller says why. */
export function RollerPicker({ rollers, value, onChange, blocked }: { rollers: RollerRow[]; value: string | null; onChange: (key: string) => void; blocked?: (key: string) => string | null }) {
  const [search, setSearch] = useState('');
  const shown = useMemo(() => {
    const words = search.trim().toLowerCase();
    const list = words ? rollers.filter((row) => `${row.code} ${row.span} ${row.cableCode} ${placeName(row) ?? ''}`.toLowerCase().includes(words)) : rollers;
    const chosen = rollers.find((row) => row.key === value);
    const first = list.slice(0, ROWS);
    return chosen && !first.includes(chosen) ? [chosen, ...first.slice(0, ROWS - 1)] : first;
  }, [rollers, search, value]);

  if (!rollers.length) return <p className="text-sm text-muted-foreground">No roller is installed at this site yet.</p>;
  return (
    <>
      {rollers.length > ROWS && <FieldSearch label="Search rollers" placeholder="Search by roller, cable or street" value={search} onChange={setSearch} />}
      <div role="radiogroup" aria-label="Roller" className="divide-y divide-border overflow-hidden rounded-lg border border-border">
        {shown.map((row) => {
          const reason = blocked?.(row.key) ?? null;
          const place = placeName(row) ?? row.cableCode;
          return reason ? (
            <div key={row.key} className="flex min-h-14 flex-col justify-center px-3 py-2">
              <span className="font-mono text-sm text-muted-foreground">{row.code}</span>
              <span className="text-xs text-muted-foreground">{reason}</span>
            </div>
          ) : (
            <ChoiceRow key={row.key} active={row.key === value} onChoose={() => onChange(row.key)} title={<span className="font-mono">{row.code}</span>} detail={place} />
          );
        })}
        {!shown.length && <p className="px-3 py-4 text-center text-xs text-muted-foreground">No roller matches.</p>}
      </div>
    </>
  );
}
