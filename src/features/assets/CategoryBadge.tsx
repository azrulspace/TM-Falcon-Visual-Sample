import { createElement, type CSSProperties } from 'react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { categoryVariables } from './colours';
import { useCategories } from './hooks';
import { categoryIcon } from './palette';

/** The category code in its category colour. The single badge for every asset and cable surface. */
export function CategoryBadge({ code, className }: { code: string; className?: string }) {
  const category = useCategories().getCategory(code);
  return (
    <Badge variant="outline" title={category?.name} style={categoryVariables(category?.colour) as CSSProperties} className={cn('category_badge rounded-[6px] border-transparent font-semibold', className)}>
      {code}
    </Badge>
  );
}

/** Round icon in the category colour. `colour` and `icon` preview a change that is not saved yet. */
export function CategoryAvatar({ code, colour, icon, className }: { code: string; colour?: string; icon?: string; className?: string }) {
  const category = useCategories().getCategory(code);
  return (
    <span aria-hidden="true" data-category-avatar={code} style={categoryVariables(colour ?? category?.colour) as CSSProperties} className={cn('category_avatar flex size-8 shrink-0 items-center justify-center rounded-full', className)}>
      {createElement(categoryIcon(icon ?? category?.icon), { className: 'size-4' })}
    </span>
  );
}
