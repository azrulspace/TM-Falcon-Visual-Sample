import { createElement } from 'react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { useCategories } from './hooks';
import { categoryIcon, colourClasses } from './palette';

/** The category code in its category colour. The single badge for every asset and cable surface. */
export function CategoryBadge({ code, className }: { code: string; className?: string }) {
  const category = useCategories().getCategory(code);
  return (
    <Badge variant="outline" title={category?.name} className={cn('rounded-[6px] border-transparent font-semibold', colourClasses(category?.colour).badge, className)}>
      {code}
    </Badge>
  );
}

/** Round icon in the category colour. */
export function CategoryAvatar({ code, className }: { code: string; className?: string }) {
  const category = useCategories().getCategory(code);
  return (
    <span aria-hidden="true" className={cn('flex size-8 shrink-0 items-center justify-center rounded-full', colourClasses(category?.colour).avatar, className)}>
      {createElement(categoryIcon(category?.icon), { className: 'size-4' })}
    </span>
  );
}
