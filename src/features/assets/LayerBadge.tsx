import { CategoryBadge } from './CategoryBadge';
import { useCategories } from './hooks';
import { parseZipName } from './importRules';

/** The category of the layer inside an import file name, when the layer is a known category. */
export function LayerBadge({ name }: { name: string }) {
  const layer = parseZipName(name).layer ?? '';
  return useCategories().getCategory(layer) ? <CategoryBadge code={layer} /> : null;
}
