/** Carries the Categories tab to the map symbols: layers, legend, popups and marker colours. */
import { CABLE_TYPE_META, POINT_ASSET_META, type CableTypeCode, type PointAssetCode } from '@/components/map/mapConfig';
import { categoryClass, categoryStyleSheet } from './colours';
import { categoryIcon, readCategoryColour } from './palette';
import type { Category } from './types';

/** Keeps one style rule per category in the page, so symbol classes follow the stored colours. */
function applyCategoryStyles(categories: Category[]) {
  let sheet = document.getElementById('category_colours');
  if (!sheet) {
    sheet = document.createElement('style');
    sheet.id = 'category_colours';
    document.head.appendChild(sheet);
  }
  sheet.textContent = categoryStyleSheet(categories);
}

export function applyMapCategories(categories: Category[]) {
  applyCategoryStyles(categories);
  for (const category of categories) {
    const own = categoryClass(category.code);
    const colour = readCategoryColour(category.colour);
    const shared = {
      fullName: category.name,
      categoryLabel: `${category.code} · ${category.name}`,
      canvasColor: colour,
      badgeClass: `${own} category_badge category_edge`,
      icon: categoryIcon(category.icon),
    };
    if (category.code in POINT_ASSET_META) Object.assign(POINT_ASSET_META[category.code as PointAssetCode], shared, { canvasRingColor: colour, dotClass: `${own} category_badge category_edge border` });
    else if (category.code in CABLE_TYPE_META) Object.assign(CABLE_TYPE_META[category.code as CableTypeCode], shared, { swatchClass: `${own} category_swatch`, lineClass: `${own} category_edge` });
  }
}
