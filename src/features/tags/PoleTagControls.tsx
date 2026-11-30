import { PreviewNotice } from '@/features/tags/PreviewNotice';
import { TagPicker } from './TagPicker';
import { TagDialogContent as DialogContent } from '@/features/tags/TagDialogContent';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { useToast } from '@/contexts/ToastContext';
import { TAG_CONFIG, findDuplicate } from './model';
import { tagTransaction, tagStore, useTagState } from './store';

type Result = import('./model').BulkResult;
export function PoleTagFilter({
  selected,
  mode,
  onChange,
}: {
  selected: string[];
  mode: 'any' | 'all';
  onChange: (ids: string[], mode: 'any' | 'all') => void;
}) {
  const { tags } = useTagState();
  const [query, setQuery] = useState('');
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <span className="text-muted-foreground">
        <PreviewNotice />
      </span>
      <Popover>
        <PopoverTrigger render={<Button size="sm" variant="outline" />}>
          Tags {selected.length > 0 && `(${selected.length})`}
        </PopoverTrigger>
        <PopoverContent className="w-64 bg-popover p-3">
          <TagPicker
            tags={tags.filter((t) => t.status !== 'Pending')}
            selected={selected}
            search={query}
            onSearch={setQuery}
            onChange={(ids) => onChange(ids, mode)}
            describe={(tag) => tag.status}
          />
        </PopoverContent>
      </Popover>
      {selected.length > 0 && (
        <>
          <div
            role="group"
            aria-label="Tag matching"
            className="flex border border-border rounded-md overflow-hidden"
          >
            {(['any', 'all'] as const).map((item) => (
              <button
                key={item}
                aria-pressed={mode === item}
                className={`px-3 min-h-10 ${mode === item ? 'bg-muted font-semibold' : ''}`}
                onClick={() => onChange(selected, item)}
              >
                Match {item}
              </button>
            ))}
          </div>
          {selected.map((id) => {
            const tag = tags.find((t) => t.id === id);
            return (
              <button
                className="rounded-md border border-border px-2 py-1"
                key={id}
                onClick={() =>
                  onChange(
                    selected.filter((item) => item !== id),
                    mode,
                  )
                }
                aria-label={`Remove ${tag?.name || id} filter`}
              >
                {tag?.name || id} ×
              </button>
            );
          })}
          <button className="text-primary" onClick={() => onChange([], mode)}>
            Clear tags
          </button>
        </>
      )}
    </div>
  );
}
export function BulkTagsDialog({
  open,
  operation,
  assets,
  actor,
  onClose,
}: {
  open: boolean;
  operation: 'add' | 'remove';
  assets: string[];
  actor: string;
  onClose: () => void;
}) {
  const state = useTagState();
  const { addToast } = useToast();
  const [selected, setSelected] = useState<string[]>([]);
  const [result, setResult] = useState<Result[] | null>(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [createNew, setCreateNew] = useState(false);
  const available = state.tags.filter((tag) =>
    operation === 'add'
      ? tag.status === 'Active'
      : assets.some((id) =>
          (state.assignments[id] || []).some((a) => a.tagId === tag.id),
        ),
  );
  const close = () => {
    setSelected([]);
    setResult(null);
    setError('');
    setSearch('');
    setCreateNew(false);
    onClose();
  };
  const overLimit =
    TAG_CONFIG.maxBulkAssets !== null &&
    assets.length > TAG_CONFIG.maxBulkAssets;
  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!value) close();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {result
              ? 'Bulk action results'
              : operation === 'add'
                ? 'Add tags'
                : 'Remove tags'}
          </DialogTitle>
        </DialogHeader>
        {result ? (
          <div role="status" aria-live="polite" className="text-sm space-y-2">
            <p>
              {operation === 'add' ? 'Added' : 'Removed'}:{' '}
              {result.filter((r) => r.status === 'changed').length}
            </p>
            <p>
              Already {operation === 'add' ? 'tagged' : 'absent'}:{' '}
              {result.filter((r) => r.status === 'already').length}
            </p>
            <p>
              Skipped: {result.filter((r) => r.status === 'skipped').length}
            </p>
            <p>Failed: {result.filter((r) => r.status === 'failed').length}</p>
            <details>
              <summary>View details</summary>
              <ul className="mt-2 max-h-48 overflow-auto">
                {result.map((r) => (
                  <li key={r.asset}>
                    {r.asset}: {r.reason}
                  </li>
                ))}
              </ul>
            </details>
          </div>
        ) : (
          <>
            <p className="text-sm">{assets.length} assets selected</p>
            {overLimit && (
              <p role="alert" className="text-sm text-destructive">
                Select no more than {TAG_CONFIG.maxBulkAssets} assets.
              </p>
            )}
            <TagPicker
              tags={available}
              selected={selected}
              search={search}
              onSearch={(text) => {
                setSearch(text);
                setCreateNew(false);
              }}
              onChange={setSelected}
              describe={
                operation === 'remove'
                  ? (tag) =>
                      assets.filter((id) =>
                        state.assignments[id]?.some((a) => a.tagId === tag.id),
                      ).length + ' assets'
                  : undefined
              }
              newName={
                operation === 'add' && !findDuplicate(state.tags, search)
                  ? { selected: createNew, onChange: setCreateNew }
                  : undefined
              }
            />
            {operation === 'remove' &&
              assets.some((id) =>
                state.assignments[id]?.some(
                  (a) =>
                    a.source === 'Device detected' &&
                    selected.includes(a.tagId),
                ),
              ) && (
                <p className="text-sm">
                  Device detected tags may be added again if the device detects
                  them again.
                </p>
              )}
            {error && (
              <p role="alert" className="text-destructive text-sm">
                {error}
              </p>
            )}
          </>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={close}>
            {result ? 'Done' : 'Cancel'}
          </Button>
          {!result && (
            <Button
              disabled={saving || (!selected.length && !createNew) || overLimit}
              onClick={async () => {
                if (saving) return;
                setSaving(true);
                await new Promise<void>((resolve) =>
                  requestAnimationFrame(() => resolve()),
                );
                try {
                  const next = tagTransaction(() => {
                    const created = createNew
                      ? tagStore.create(search, actor, true)
                      : null;
                    const ids = [...selected, ...(created ? [created.id] : [])];
                    return ids.length
                      ? tagStore.bulk(assets, ids, operation, actor)
                      : null;
                  });
                  if (!next) {
                    addToast('success', 'Tag submitted for approval.');
                    close();
                    return;
                  }
                  setResult(next);
                  addToast(
                    'success',
                    `Updated ${next.filter((r) => r.status === 'changed').length} assets.`,
                  );
                } catch (e) {
                  setError(
                    e instanceof Error ? e.message : 'Unable to apply tags.',
                  );
                } finally {
                  setSaving(false);
                }
              }}
            >
              {saving
                ? 'Saving…'
                : error
                  ? 'Retry'
                  : operation === 'add'
                    ? 'Add to'
                    : 'Remove from'}{' '}
              {assets.length} assets
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
