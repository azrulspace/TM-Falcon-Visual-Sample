import { TableError, TableLoading } from '@/components/common/TableParts';
import { CategoryCard } from '@/features/assets/CategoryCard';
import { CATEGORY_ORDER } from '@/features/assets/config';
import { useAssetPermissions, useAssetsLoad, useCategories } from '@/features/assets/hooks';
import { RegisterShell } from '@/features/assets/RegisterShell';
import { categoriesOf } from '@/features/assets/rules';

/** The Categories tab: the one place that sets category names, colours and icons. */
export default function CategoryRegister() {
  const { categories } = useCategories();
  const { canAdmin } = useAssetPermissions();
  const load = useAssetsLoad();
  return (
    <RegisterShell tab="categories" intro="How each kind of asset looks in lists and on the map. You can change its name, colour and icon." writes={canAdmin}>
      {load.status === 'loading' ? (
        <TableLoading label="Loading categories" />
      ) : load.status === 'error' ? (
        <TableError message={load.message ?? 'Unable to load categories. Try again.'} onRetry={load.retry} />
      ) : (
        <div className="space-y-3">
          {!canAdmin && <p className="text-xs text-muted-foreground">Only an Admin can change categories.</p>}
          {categoriesOf(categories, CATEGORY_ORDER).map((category) => (
            <CategoryCard key={category.code} category={category} editable={canAdmin} />
          ))}
        </div>
      )}
    </RegisterShell>
  );
}
