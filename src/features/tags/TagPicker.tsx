import { X } from 'lucide-react';
import { TAG_MESSAGES } from './config';
import { pickName, TagCombobox, type TagPick } from './TagCombobox';

export type { TagPick };

const pickKey = (pick: TagPick) => (pick.kind === 'create' ? `create:${pick.name.toLowerCase()}` : pick.tag.id);
const pickLabel = (pick: TagPick) => (pick.kind === 'create' ? `${pick.name} (new)` : pickName(pick));

/**
 * Tag picker (section 3.2 item 7) with three modes.
 * asset: collect several tags, then the caller saves them in one write.
 * bulk: one tag at a time for bulk add or remove.
 * event: every pick is handed to the caller at once (inline field on the event page).
 */
export function TagPicker(
  props:
    | {
        mode: 'asset';
        assignedIds: string[];
        selected: TagPick[];
        onChange: (picks: TagPick[]) => void;
        /** How many more tags the asset can take. */
        remaining: number;
      }
    | {
        mode: 'bulk';
        selected: TagPick | null;
        onChange: (pick: TagPick | null) => void;
        allowCreate: boolean;
        /** Only these tags can be chosen (remove mode lists tags on the selection). */
        onlyIds?: string[];
      }
    | {
        mode: 'event';
        assignedIds: string[];
        onPick: (pick: TagPick) => Promise<boolean | void>;
        atLimit: boolean;
        disabled?: boolean;
        autoFocus?: boolean;
      },
) {
  if (props.mode === 'event') {
    return (
      <TagCombobox
        scope="event"
        noun="event"
        label="Add a tag to this event"
        excludeIds={props.assignedIds}
        onPick={props.onPick}
        limitMessage={props.atLimit ? TAG_MESSAGES.eventLimit : undefined}
        disabled={props.disabled}
        autoFocus={props.autoFocus}
      />
    );
  }

  if (props.mode === 'bulk') {
    const { selected, onChange, allowCreate, onlyIds } = props;
    return (
      <div className="space-y-2">
        {selected ? (
          <span className="inline-flex h-7 items-center gap-1 rounded-full border border-border bg-background pl-2.5 pr-1 text-xs">
            {pickLabel(selected)}
            <button type="button" aria-label={`Clear ${pickLabel(selected)}`} onClick={() => onChange(null)} className="flex size-5 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground">
              <X className="size-3" />
            </button>
          </span>
        ) : (
          <TagComboboxRestricted onlyIds={onlyIds} allowCreate={allowCreate} onPick={(pick) => onChange(pick)} />
        )}
      </div>
    );
  }

  const { assignedIds, selected, onChange, remaining } = props;
  const chosenIds = selected.flatMap((pick) => (pick.kind === 'create' ? [] : [pick.tag.id]));
  return (
    <div className="space-y-2">
      <TagCombobox
        scope="asset"
        noun="asset"
        label="Search or create tags"
        placeholder="Search or create tags"
        autoFocus
        excludeIds={[...assignedIds, ...chosenIds]}
        limitMessage={remaining - selected.length <= 0 ? TAG_MESSAGES.assetLimit : undefined}
        onPick={(pick) => {
          if (selected.some((item) => pickKey(item) === pickKey(pick))) return;
          onChange([...selected, pick]);
        }}
      />
      {selected.length > 0 && (
        <ul aria-label="Tags to add" className="flex flex-wrap gap-1.5">
          {selected.map((pick) => (
            <li key={pickKey(pick)} className="inline-flex h-7 items-center gap-1 rounded-full border border-border bg-background pl-2.5 pr-1 text-xs">
              {pickLabel(pick)}
              <button
                type="button"
                aria-label={`Do not add ${pickLabel(pick)}`}
                onClick={() => onChange(selected.filter((item) => pickKey(item) !== pickKey(pick)))}
                className="flex size-5 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="size-3" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Bulk remove may only offer tags present on the selection. */
function TagComboboxRestricted({ onlyIds, allowCreate, onPick }: { onlyIds?: string[]; allowCreate: boolean; onPick: (pick: TagPick) => void }) {
  return (
    <TagCombobox
      scope="bulk"
      noun="selection"
      label="Choose a tag"
      placeholder={allowCreate ? 'Search or create a tag' : 'Search tags on the selection'}
      autoFocus
      allowCreate={allowCreate}
      excludeIds={[]}
      restrictToIds={onlyIds}
      onPick={(pick) => {
        onPick(pick);
      }}
    />
  );
}
