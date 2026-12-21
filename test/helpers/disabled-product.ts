import type { ProductEntry } from '../../src/shared/products';
import { DEFAULT_CATEGORIES } from '../../src/shared/products';

/** Test-only product id — not present in production registry. */
export const DISABLED_PRODUCT_ID = 'fixture-disabled-product';

export const disabledProductFixture: ProductEntry = {
  id: DISABLED_PRODUCT_ID,
  name: { zh: '禁用产品（测试）', en: 'Disabled (test)' },
  enabled: false,
  allowedCategories: DEFAULT_CATEGORIES,
};