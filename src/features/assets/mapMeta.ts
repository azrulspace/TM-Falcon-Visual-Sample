/** Carries the Categories tab to the map symbols: layers, legend, popups and marker colours. */
import { CABLE_TYPE_META, POINT_ASSET_META, type CableTypeCode, type PointAssetCode } from '@/components/map/mapConfig';
import { categoryIcon, colourClasses, readCategoryColour } from './palette';
import type { Category } from './types';

export function applyMapCategories(categories: Category[]) {
  for (const category of categories) {
    const classes = colourClasses(category.colour);
    const colour = readCategoryColour(category.colour);
    const shared = {
      fullName: category.name,
      categoryLabel: `${category.code} · ${category.name}`,
      canvasColor: colour,
      badgeClass: `${classes.badge} ${classes.edge}`,
      icon: categoryIcon(category.icon),
    };
    if (category.code in POINT_ASSET_META) Object.assign(POINT_ASSET_META[category.code as PointAssetCode], shared, { canvasRingColor: colour, dotClass: `${classes.badge} border ${classes.edge}` });
    else if (category.code in CABLE_TYPE_META) Object.assign(CABLE_TYPE_META[category.code as CableTypeCode], shared, { swatchClass: classes.swatch });
  }
}
