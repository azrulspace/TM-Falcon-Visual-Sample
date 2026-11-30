import { useState } from 'react';
import { cn } from '@/lib/utils';
import { assetsApi } from './store';
import type { AssetFailureKind } from './types';

const FAILURES: { value: AssetFailureKind; label: string }[] = [
  { value: 'none', label: 'Normal' },
  { value: 'fail', label: 'Next save fails' },
  { value: 'conflict', label: 'Next save conflicts' },
  { value: 'slow', label: 'Slow network' },
];

/** Asset entries of Prototype tools: failure injection for the asset register. */
export function AssetsTools() {
  const [failure, setFailure] = useState<AssetFailureKind>('none');
  return (
    <section className="space-y-2 border-b border-border px-4 py-3">
      <h3 className="text-xs font-semibold text-foreground">Asset failure injection</h3>
      <div role="radiogroup" aria-label="Asset failure injection" className="grid grid-cols-2 gap-2">
        {FAILURES.map((option) => (
          <label key={option.value} className={cn('flex min-h-9 cursor-pointer items-center gap-2 rounded-md border border-border px-2.5 text-xs', failure === option.value && 'border-primary bg-primary/10')}>
            <input
              type="radio"
              name="asset-failure"
              checked={failure === option.value}
              onChange={() => {
                setFailure(option.value);
                assetsApi.injectFailure(option.value);
              }}
            />
            {option.label}
          </label>
        ))}
      </div>
    </section>
  );
}
