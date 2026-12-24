import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { BentoCard } from '@/components/common/Bento';

/** Round numbers for the value axis: 0 and up to four steps that cover `max`. */
export function axisTicks(max: number): number[] {
  const rough = max / 4;
  const power = 10 ** Math.floor(Math.log10(Math.max(rough, 1)));
  const step = [1, 2, 2.5, 5, 10].map((factor) => factor * power).find((candidate) => candidate >= rough) ?? 10 * power;
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => i * step);
}

/** The card of one chart or table: title, what it shows, content and source (a bento card). */
export function TicketCard({ title, description, info, icon, source, action, children, className, flush = false }: { title: string; description: ReactNode; info?: ReactNode; icon?: LucideIcon; source: string; action?: ReactNode; children: ReactNode; className?: string; flush?: boolean }) {
  return (
    <BentoCard title={title} description={description} info={info} icon={icon} source={source} action={action} className={className} flush={flush}>
      {children}
    </BentoCard>
  );
}
