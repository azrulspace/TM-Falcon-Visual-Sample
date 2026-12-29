import { CalendarX2, ClipboardCheck, Shield, TriangleAlert } from 'lucide-react';
import { RelativeTime } from '@/components/common/RelativeTime';
import { ListRow, SentPill } from './parts';
import { sentLink } from './paths';
import type { SentItem } from './rules';

const ICON = { event: TriangleAlert, roller: Shield, check: ClipboardCheck, blocked: CalendarX2 } as const;

/** Something this person sent, with where it stands now. */
export function SentRow({ item }: { item: SentItem }) {
  const Icon = ICON[item.kind];
  return (
    <ListRow
      stack
      to={sentLink(item)}
      icon={<Icon className="size-4" strokeWidth={1.5} />}
      title={item.title}
      detail={
        <>
          <span className="font-mono">{item.id}</span> · <RelativeTime date={item.at} showTooltip={false} />
        </>
      }
      trailing={<SentPill status={item.status} tone={item.tone} />}
    />
  );
}
