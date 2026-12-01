import { TAG_MESSAGES } from './config';
import { TagCombobox, type TagPick } from './TagCombobox';

export type { TagPick };

/** Tag picker of an event: every pick is handed to the caller at once (inline field on the event page). */
export function TagPicker({
  assignedIds,
  onPick,
  atLimit,
  disabled,
  autoFocus,
}: {
  assignedIds: string[];
  onPick: (pick: TagPick) => Promise<boolean | void>;
  atLimit: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
}) {
  return (
    <TagCombobox
      scope="event"
      noun="event"
      label="Add a tag to this event"
      excludeIds={assignedIds}
      onPick={onPick}
      limitMessage={atLimit ? TAG_MESSAGES.eventLimit : undefined}
      disabled={disabled}
      autoFocus={autoFocus}
    />
  );
}
