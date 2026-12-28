import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { RelativeTime } from '@/components/common/RelativeTime';
import { cn } from '@/lib/utils';
import { SentPill } from './parts';
import { sentLink } from './paths';
import { placeParts } from './place';
import type { SentItem } from './rules';

/** One thing that was sent or still waits: what, where and when, and the one status it has now. */
export function SentCard({ to, title, detail, pill, children }: { to?: string | null; title: string; detail: ReactNode; pill: ReactNode; children?: ReactNode }) {
  const look = 'flex min-h-16 items-center gap-3 px-4 py-3';
  const body = (
    <>
      <span className="min-w-0 flex-1">
        <span className="type-16 line-clamp-2 font-semibold text-foreground">{title}</span>
        <span className="line-clamp-2 text-sm text-muted-foreground">{detail}</span>
      </span>
      {pill}
    </>
  );
  return (
    <li>
      {to ? (
        <Link to={to} className={cn(look, 'hover:bg-muted focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring')}>
          {body}
        </Link>
      ) : (
        <div className={look}>{body}</div>
      )}
      {children}
    </li>
  );
}

/** Something this person sent, with where it stands now. */
export function SentRow({ item }: { item: SentItem }) {
  return (
    <SentCard
      to={sentLink(item)}
      title={item.title}
      detail={
        <>
          {item.place && `${placeParts(item.place).title}, `}
          <RelativeTime date={item.at} showTooltip={false} />
        </>
      }
      pill={<SentPill status={item.status} tone={item.tone} />}
    />
  );
}
