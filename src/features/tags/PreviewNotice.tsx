import { Badge } from '@/components/ui/badge';

export function PreviewNotice() {
  return (
    <span className="inline-flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
      <Badge variant="outline">Preview data</Badge>Saving is not connected yet
    </span>
  );
}
