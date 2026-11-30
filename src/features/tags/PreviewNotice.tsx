import { PrototypeNotice } from '@/components/common/PrototypeNotice';
import { tagsPreview } from './store';

/**
 * Honesty chip (section 3.8). Shown on every page that writes tag data and never hidden.
 * Without the local adapter it says the feature is not available yet.
 */
export function PreviewNotice({ className }: { className?: string }) {
  return <PrototypeNotice available={tagsPreview} className={className} />;
}

export { PreviewNotice as PrototypeChip };
