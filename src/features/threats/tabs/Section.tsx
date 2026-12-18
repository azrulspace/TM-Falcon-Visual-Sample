import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { BentoCard } from '@/components/common/Bento';

/** Card section of the threat tabs: a bento card whose content runs to the panel edge. */
export function Section({ title, icon, meta, description, children, className }: { title: string; icon: LucideIcon; meta?: ReactNode; description?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <BentoCard flush title={title} icon={icon} description={description} action={meta} className={className}>
      {children}
    </BentoCard>
  );
}
