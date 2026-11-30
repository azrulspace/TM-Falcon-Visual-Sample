import { Badge } from '@/components/ui/badge';
import { TAG_MESSAGES } from './config';
import { tagsPreview } from './store';

/**
 * Honesty chip (section 3.8). Shown on every page that writes tag data and never hidden.
 * Without the local adapter it says the feature is not available yet.
 */
export function PreviewNotice({ className }: { className?: string }) {
  return (
    <Badge variant="outline" className={className ? `rounded-full text-muted-foreground ${className}` : 'rounded-full text-muted-foreground'}>
      {tagsPreview ? TAG_MESSAGES.prototypeChip : TAG_MESSAGES.notAvailable}
    </Badge>
  );
}

export { PreviewNotice as PrototypeChip };
