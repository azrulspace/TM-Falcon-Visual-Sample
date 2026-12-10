import { CheckCircle2, CircleDashed, Wrench } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import type { RollerCondition } from './types';

const PILL = 'inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-[6px] border px-2 text-xs font-medium';

const STYLE: Record<RollerCondition, { className: string; icon: typeof Wrench }> = {
  Good: { className: 'border-status-online-border bg-status-online-tint text-status-online', icon: CheckCircle2 },
  'Needs maintenance': { className: 'border-status-warning-border bg-status-warning-tint text-status-warning', icon: Wrench },
};

/** Latest inspected condition of a roller; null means nobody has inspected it yet. */
export function ConditionBadge({ condition }: { condition: RollerCondition | null }) {
  const style = condition ? STYLE[condition] : { className: 'border-border bg-muted text-muted-foreground', icon: CircleDashed };
  return (
    <span className={cn(PILL, style.className)}>
      <style.icon className="size-3 shrink-0" strokeWidth={1.5} />
      {condition ?? 'Not inspected'}
    </span>
  );
}

/** The roller code, or a note that the asset register holds no roller for this installation yet. */
export function RollerCode({ code }: { code: string | null }) {
  if (code) return <span className="font-mono font-semibold text-foreground">{code}</span>;
  return (
    <Tooltip>
      <TooltipTrigger render={<span className={cn(PILL, 'border-status-warning-border bg-status-warning-tint text-status-warning')}>Not in register</span>} />
      <TooltipContent className="max-w-64 text-xs">Recorded on the request. The asset register has no roller for it yet, so it has no code or map point.</TooltipContent>
    </Tooltip>
  );
}
