import { Cpu, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { formatAbsoluteMYT } from '@/lib/dateTime';
import type { Assignment, Tag } from './model';

export function AssignmentChip({
  tag,
  assignment,
  onRemove,
}: {
  tag: Tag;
  assignment: Assignment;
  onRemove?: () => void;
}) {
  return (
    <Badge variant="outline" className="h-auto min-h-6 gap-1">
      <Tooltip>
        <TooltipTrigger
          render={
            <span
              role="group"
              tabIndex={0}
              className="inline-flex gap-1 items-center"
              aria-label={tag.name + ', ' + assignment.source.toLowerCase()}
            />
          }
        >
          {assignment.source === 'Device detected' && (
            <Cpu className="size-4" strokeWidth={1.5} />
          )}
          {tag.name}
          {tag.status !== 'Active' && ' (' + tag.status.toLowerCase() + ')'}
        </TooltipTrigger>
        <TooltipContent>
          <span>
            Added by {assignment.addedBy} ·{' '}
            {formatAbsoluteMYT(assignment.addedAt)}
            {assignment.device && (
              <>
                <br />
                Detected by {assignment.device}
              </>
            )}
            {assignment.lastDetectedAt && (
              <>
                <br />
                Last detected {formatAbsoluteMYT(assignment.lastDetectedAt)}
              </>
            )}
            {tag.status === 'Inactive' && (
              <>
                <br />
                This tag is inactive. It can't be added to other assets.
              </>
            )}
          </span>
        </TooltipContent>
      </Tooltip>
      {onRemove && (
        <button
          aria-label={'Remove tag ' + tag.name}
          onClick={onRemove}
          className="inline-flex items-center justify-center min-h-6 min-w-6 [@media(pointer:coarse)]:size-11"
        >
          <X className="size-4" strokeWidth={1.5} />
        </button>
      )}
    </Badge>
  );
}
