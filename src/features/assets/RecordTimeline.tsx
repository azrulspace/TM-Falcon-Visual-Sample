import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Cpu, History, Pencil, Plus, RotateCcw, ShieldAlert, Tag as TagIcon, Trash2, Upload, type LucideIcon } from 'lucide-react';
import { TableEmpty } from '@/components/common/TableParts';
import { Button } from '@/components/ui/button';
import { BulkActionDialog } from '@/features/tags/asset/BulkActionDialog';
import { useTagAudit, useTagState } from '@/features/tags/hooks';
import { describeAudit } from '@/features/tags/rules';
import { tagsPreview } from '@/features/tags/store';
import { useUiMode } from '@/hooks/useUiMode';
import { formatEventDate } from '@/lib/dateTime';
import { cn } from '@/lib/utils';
import { useAssetAudit } from './hooks';
import { auditChanges, auditTitle } from './rules';
import type { AssetAudit } from './types';

const ICONS: Record<AssetAudit['action'], LucideIcon> = {
  created: Plus,
  updated: Pencil,
  state_changed: Pencil,
  moved: Pencil,
  deleted: Trash2,
  restored: RotateCcw,
  imported: Upload,
};

type Kind = 'changes' | 'tags' | 'risk';

interface Item {
  id: string;
  at: string;
  actor: string;
  kind: Kind;
  title: string;
  icon: LucideIcon;
  detail?: ReactNode;
  bulkId?: string;
}

const FILTERS: Array<{ value: 'all' | Kind; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'tags', label: 'Tags' },
  { value: 'risk', label: 'Risk' },
  { value: 'changes', label: 'Changes' },
];

/** Tag and risk entries of one asset, read from the tag audit trail. */
function useTagItems(assetId: string | undefined): Item[] {
  const doc = useTagState();
  const entries = useTagAudit(useMemo(() => ({ assetId: assetId ?? 'none' }), [assetId]));
  return useMemo(
    () =>
      !assetId || !tagsPreview
        ? []
        : entries.map((entry) => {
            const risk = entry.action === 'risk.reviewed';
            return {
              id: entry.id,
              at: entry.at,
              actor: entry.actor,
              kind: risk ? 'risk' : 'tags',
              title: describeAudit(doc, entry),
              icon: risk ? ShieldAlert : entry.actor === 'System' ? Cpu : TagIcon,
              bulkId: entry.bulkId,
            };
          }),
    [assetId, doc, entries],
  );
}

/**
 * Everything that happened to one record, newest first, with who and when. For assets it also
 * holds tag and risk entries, with a filter by kind.
 */
export function RecordTimeline({ entityId, withTags = false }: { entityId: string; withTags?: boolean }) {
  const audit = useAssetAudit(entityId);
  const tagItems = useTagItems(withTags ? entityId : undefined);
  const { isTablet } = useUiMode();
  const [filter, setFilter] = useState<'all' | Kind>('all');
  const [shown, setShown] = useState(20);
  const [bulkId, setBulkId] = useState<string | null>(null);
  const opener = useRef<HTMLElement | null>(null);

  const items = useMemo<Item[]>(() => {
    const changes: Item[] = audit.map((entry) => ({
      id: entry.id,
      at: entry.at,
      actor: entry.actor,
      kind: 'changes',
      title: auditTitle(entry),
      icon: ICONS[entry.action],
      detail: auditChanges(entry).map((change) => (
        <p key={change.field} className="break-words text-foreground">
          {change.field}: <span className="text-muted-foreground">{change.before}</span> to {change.after}
        </p>
      )),
    }));
    return [...changes, ...tagItems].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  }, [audit, tagItems]);
  const visible = items.filter((item) => filter === 'all' || item.kind === filter);

  return (
    <section aria-label="Timeline" className="rounded-xl border border-border bg-card p-4 shadow-xs">
      {withTags && (
        <div role="radiogroup" aria-label="Timeline entries" className="mb-4 inline-flex flex-wrap gap-1 rounded-lg border border-border bg-muted p-0.5">
          {FILTERS.map((option) => (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={filter === option.value}
              onClick={() => {
                setFilter(option.value);
                setShown(20);
              }}
              className={cn(
                'rounded-md px-3 text-xs font-medium outline-none focus-visible:ring-1 focus-visible:ring-primary',
                isTablet ? 'h-11 text-sm' : 'h-7',
                filter === option.value ? 'bg-card font-semibold text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
      )}
      {visible.length === 0 ? (
        <TableEmpty icon={<History className="size-5" />} title="No activity yet." />
      ) : (
        <ol className="space-y-4 text-xs">
          {visible.slice(0, shown).map(({ icon: Icon, ...item }) => (
            <li key={item.id} className="flex items-start gap-3">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                <Icon className="size-3.5" aria-hidden="true" />
              </span>
              <div className="min-w-0 space-y-1">
                <p className="font-semibold text-foreground">{item.title}</p>
                {item.detail}
                <p className="text-muted-foreground">
                  {item.actor}, {formatEventDate(item.at)}
                </p>
                {item.bulkId && (
                  <button
                    type="button"
                    onClick={(event) => {
                      opener.current = event.currentTarget;
                      setBulkId(item.bulkId!);
                    }}
                    className="rounded text-link outline-none hover:text-link-hover hover:underline focus-visible:ring-1 focus-visible:ring-primary"
                  >
                    Part of a bulk action
                  </button>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
      {visible.length > shown && (
        <Button variant="outline" size="sm" className="mt-4 h-8 px-3 text-xs" onClick={() => setShown((count) => count + 20)}>
          Show more
        </Button>
      )}
      <BulkActionDialog bulkId={bulkId} onClose={() => setBulkId(null)} finalFocus={opener} />
    </section>
  );
}
