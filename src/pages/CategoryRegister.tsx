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
    <RegisterShell tab="categories" intro="The name, colour and icon of each category, as the lists and the map show them. The code and the kind cannot change." writes={canAdmin}>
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
