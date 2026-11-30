import { PreviewNotice } from '@/features/tags/PreviewNotice';
import { TagPicker } from './TagPicker';
import { TagRelativeTime } from './TagRelativeTime';
import { useUiMode } from '@/hooks/useUiMode';
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
  PopoverTitle,
} from '@/components/ui/popover';
import { TagDialogContent as DialogContent } from '@/features/tags/TagDialogContent';
import { useRef, useState } from 'react';
import { AssignmentChip } from './AssignmentChip';
import { SeverityBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogHeader,
  DialogTrigger,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { useToast } from '@/contexts/ToastContext';
import { formatAbsoluteMYT } from '@/lib/dateTime';
import {
  findDuplicate,
  normalizeTagName,
  tagPermissions,
  TAG_CONFIG,
  type Assignment,
  type RiskLevel,
} from './model';
import type { UserRole } from '@/lib/permissions';
import { tagTransaction, tagStore, tagsPreview, useTagState } from './store';

export function AssetTags({
  asset,
  role,
  actor,
}: {
  asset: string;
  role: UserRole;
  actor: string;
}) {
  const { isTablet } = useUiMode();
  const state = useTagState();
  const { addToast } = useToast();
  const [picker, setPicker] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [includeNew, setIncludeNew] = useState(false);
  const [level, setLevel] = useState<RiskLevel | ''>('');
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [ack, setAck] = useState(false);
  const [error, setError] = useState('');
  const [removeError, setRemoveError] = useState('');
  const [detected, setDetected] = useState<Assignment | null>(null);
  const reviewButtonRef = useRef<HTMLButtonElement>(null);
  const tagsHeadingRef = useRef<HTMLHeadingElement>(null);
  const levelRef = useRef<HTMLInputElement>(null);
  const ackRef = useRef<HTMLInputElement>(null);
  const assignments = state.assignments[asset] || [];
  const review = state.reviews[asset];
  const canEdit = tagPermissions(role).canEditAsset;
  const normalized = normalizeTagName(search);
  const duplicate = findDuplicate(state.tags, normalized);
  const options = state.tags.filter(
    (t) =>
      t.status === 'Active' &&
      t.name.toLocaleLowerCase().includes(normalized.toLocaleLowerCase()),
  );
  const limit = TAG_CONFIG.maxTagsPerAsset;
  const atLimit = limit !== null && assignments.length >= limit;
  const remove = (a: Assignment) => {
    try {
      tagStore.remove(asset, a.tagId, actor);
    } catch {
      if (a.source === 'Device detected')
        setRemoveError('Unable to remove tag. Please retry.');
      else addToast('error', 'Unable to remove tag. Please retry.');
      return;
    }
    addToast('success', 'Tag removed.', undefined, {
      action: {
        label: 'Undo',
        onClick: () => {
          try {
            tagStore.restore(asset, a, actor);
          } catch {
            addToast('error', 'Unable to restore tag.');
          }
        },
      },
    });
    setDetected(null);
  };
  const togglePicker = (open: boolean) => {
    if (open) {
      setSelected([]);
      setSearch('');
      setIncludeNew(false);
      setError('');
    }
    setPicker(open);
  };
  const pickerButton = (
    <Button size="sm" variant="outline" disabled={!tagsPreview || atLimit} />
  );
  const pickerFields = (
    <>
      <TagPicker
        tags={options}
        selected={selected}
        assigned={assignments.map((a) => a.tagId)}
        search={search}
        onSearch={(text) => {
          setSearch(text);
          setIncludeNew(false);
        }}
        onChange={setSelected}
        newName={
          duplicate
            ? undefined
            : { selected: includeNew, onChange: setIncludeNew }
        }
      />
      {duplicate && duplicate.status !== 'Active' && (
        <p className="text-xs">
          {duplicate.name} is {duplicate.status.toLowerCase()}.
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="outline" onClick={() => setPicker(false)}>
          Cancel
        </Button>
        <Button
          disabled={saving || (!selected.length && !includeNew)}
          onClick={async () => {
            setSaving(true);
            await new Promise<void>((resolve) =>
              requestAnimationFrame(() => resolve()),
            );
            try {
              if (
                limit !== null &&
                assignments.length + selected.length + Number(includeNew) >
                  limit
              )
                throw new Error('Tag limit reached.');
              const created = tagTransaction(() => {
                const created = includeNew
                  ? tagStore.create(normalized, actor, true)
                  : null;
                const ids = [...selected, ...(created ? [created.id] : [])];
                if (ids.length) tagStore.add(asset, ids, actor);
                return created;
              });
              setPicker(false);
              addToast(
                'success',
                created?.status === 'Pending'
                  ? 'Tag submitted for approval.'
                  : 'Tags added.',
              );
            } catch (e) {
              setError(e instanceof Error ? e.message : 'Unable to add tags.');
            } finally {
              setSaving(false);
            }
          }}
        >
          {saving
            ? 'Saving…'
            : error
              ? 'Retry'
              : 'Add ' + (selected.length + Number(includeNew)) + ' tags'}
        </Button>
      </div>
    </>
  );
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
      <section className="rounded-xl border border-border bg-card overflow-hidden">
        <header className="px-5 min-h-12 border-b border-border flex items-center justify-between">
          <h2
            ref={tagsHeadingRef}
            tabIndex={-1}
            className="text-sm font-semibold"
          >
            Tags{' '}
            <span className="text-muted-foreground">
              ({assignments.length}
              {limit !== null && ` of ${limit}`})
            </span>
          </h2>
          {canEdit && (
            <span
              title={
                !tagsPreview
                  ? 'Not available yet'
                  : atLimit
                    ? 'Tag limit reached'
                    : undefined
              }
            >
              {isTablet ? (
                <Dialog open={picker} onOpenChange={togglePicker}>
                  <DialogTrigger render={pickerButton}>Add tags</DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Add tags</DialogTitle>
                    </DialogHeader>
                    {pickerFields}
                  </DialogContent>
                </Dialog>
              ) : (
                <Popover open={picker} onOpenChange={togglePicker}>
                  <PopoverTrigger render={pickerButton}>
                    Add tags
                  </PopoverTrigger>
                  <PopoverContent
                    align="end"
                    className="w-80 border border-border p-4"
                  >
                    <PopoverTitle>Add tags</PopoverTitle>
                    {pickerFields}
                  </PopoverContent>
                </Popover>
              )}
            </span>
          )}
        </header>
        <div className="p-5 text-xs">
          {tagsPreview && (
            <p className="text-muted-foreground mb-3">
              <PreviewNotice />
            </p>
          )}
          {!tagsPreview ? (
            <p className="text-muted-foreground">Tags are not available yet.</p>
          ) : assignments.length === 0 ? (
            <p className="text-muted-foreground">No tags yet</p>
          ) : (
            ['Manual', 'Device detected'].map((source) => {
              const group = assignments.filter((a) => a.source === source);
              return (
                group.length > 0 && (
                  <div key={source} className="mb-3">
                    <p className="text-muted-foreground mb-2">
                      {source} ({group.length})
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {group.map((a) => {
                        const tag = state.tags.find((t) => t.id === a.tagId);
                        return (
                          tag && (
                            <AssignmentChip
                              key={a.tagId}
                              tag={tag}
                              assignment={a}
                              onRemove={
                                canEdit &&
                                (a.source === 'Manual' ||
                                  TAG_CONFIG.allowRemoveDetected)
                                  ? () =>
                                      a.source === 'Manual'
                                        ? remove(a)
                                        : setDetected(a)
                                  : undefined
                              }
                            />
                          )
                        );
                      })}
                    </div>
                  </div>
                )
              );
            })
          )}
        </div>
      </section>
      <section className="rounded-xl border border-border bg-card overflow-hidden">
        <header className="px-5 min-h-12 border-b border-border flex items-center justify-between">
          <h2 className="text-sm font-semibold">Risk level</h2>
          {canEdit && (
            <span title={!tagsPreview ? 'Not available yet' : undefined}>
              <Button
                size="sm"
                variant="outline"
                ref={reviewButtonRef}
                disabled={!tagsPreview}
                onClick={() => {
                  setLevel(review?.level || '');
                  setAck(false);
                  setSaveFailed(false);
                  setError('');
                  setReviewOpen(true);
                }}
              >
                {review ? 'Review again' : 'Review risk'}
              </Button>
            </span>
          )}
        </header>
        <div className="p-5 text-xs space-y-2">
          <p className="font-semibold">
            {review ? (
              <SeverityBadge severity={review.level} size="sm" />
            ) : tagsPreview ? (
              <span className="rounded-md border border-border px-2 py-1">
                Not reviewed
              </span>
            ) : (
              'Unavailable'
            )}
          </p>
          <p className="text-muted-foreground">
            {review
              ? `Reviewed ${formatAbsoluteMYT(review.reviewedAt)} by ${review.reviewer}`
              : tagsPreview
                ? 'No risk level has been recorded for this asset.'
                : 'Risk reviews are not available yet.'}
          </p>
          {review && <TagRelativeTime date={review.reviewedAt} />}
          <p className="text-muted-foreground">
            Risk level is set by a person. Tags don't change it.
          </p>
        </div>
      </section>
      <Dialog
        open={detected !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDetected(null);
            setRemoveError('');
          }
        }}
      >
        <DialogContent finalFocus={tagsHeadingRef}>
          <DialogHeader>
            <DialogTitle>Remove device detected tag</DialogTitle>
          </DialogHeader>
          <p className="text-sm">
            This tag may be added again if the device detects it again.
          </p>
          {removeError && (
            <p role="alert" className="text-sm text-destructive">
              {removeError}
            </p>
          )}
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setDetected(null);
                setRemoveError('');
              }}
            >
              Cancel
            </Button>
            <Button
              disabled={saving}
              onClick={async () => {
                if (!detected || saving) return;
                setSaving(true);
                setRemoveError('');
                try {
                  await new Promise<void>((resolve) =>
                    requestAnimationFrame(() => resolve()),
                  );
                  remove(detected);
                } finally {
                  setSaving(false);
                }
              }}
            >
              {saving ? 'Saving…' : removeError ? 'Retry' : 'Remove tag'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={reviewOpen} onOpenChange={setReviewOpen}>
        <DialogContent finalFocus={reviewButtonRef}>
          <DialogHeader>
            <DialogTitle>Review risk level</DialogTitle>
          </DialogHeader>
          <p className="text-xs text-muted-foreground">{asset}</p>
          <fieldset>
            <legend className="text-sm font-medium mb-2">Risk level</legend>
            <div className="inline-flex rounded-md border border-border divide-x divide-border">
              {TAG_CONFIG.riskLevels.map((l, index) => (
                <label
                  key={l}
                  className={
                    'inline-flex items-center gap-2 min-h-11 px-3 text-sm cursor-pointer focus-within:ring-1 ' +
                    (level === l ? 'bg-muted font-semibold' : '')
                  }
                >
                  <input
                    ref={index === 0 ? levelRef : undefined}
                    className="sr-only"
                    type="radio"
                    name="risk"
                    checked={level === l}
                    onChange={() => {
                      setLevel(l);
                      setError('');
                      setSaveFailed(false);
                    }}
                  />{' '}
                  <span
                    aria-hidden
                    className={
                      'size-2 rounded-full ' +
                      {
                        Low: 'bg-status-info',
                        Medium: 'bg-status-warning',
                        High: 'bg-status-offline',
                      }[l]
                    }
                  />
                  {l}
                </label>
              ))}
            </div>
          </fieldset>
          <p className="text-xs text-muted-foreground">
            Review date: Recorded when you save
            <br />
            Reviewer: {actor}
          </p>
          <label className="text-sm flex gap-2">
            <input
              ref={ackRef}
              type="checkbox"
              checked={ack}
              onChange={(e) => {
                setAck(e.target.checked);
                setError('');
                setSaveFailed(false);
              }}
            />{' '}
            I've reviewed this asset and confirm this risk level.
          </label>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setReviewOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={saving}
              onClick={async () => {
                if (!level || !ack) {
                  setError(
                    !level
                      ? 'Select a risk level.'
                      : 'Confirm that you reviewed this asset.',
                  );
                  (!level ? levelRef : ackRef).current?.focus();
                  return;
                }
                try {
                  setSaving(true);
                  await new Promise<void>((resolve) =>
                    requestAnimationFrame(() => resolve()),
                  );
                  tagStore.review(asset, level, actor, ack);
                  setReviewOpen(false);
                  addToast('success', 'Risk review saved.');
                } catch (e) {
                  setSaveFailed(true);
                  setError(e instanceof Error ? e.message : 'Unable to save.');
                } finally {
                  setSaving(false);
                }
              }}
            >
              {saving ? 'Saving…' : saveFailed ? 'Retry' : 'Save review'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
