import { afterEach, describe, expect, it, vi } from 'vitest';
import * as products from '../src/shared/products';
import { getEnabledProducts, getProductById, isCategoryAllowed, isProductAllowed } from '../src/shared/products';
import { DISABLED_PRODUCT_ID, disabledProductFixture } from './helpers/disabled-product';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('product whitelist', () => {
  it('lists enabled products in registry order', () => {
    expect(getEnabledProducts().map((p) => p.id)).toEqual(['qingsys', 'myledger', 'agentcue']);
  });

  it('allows enabled products', () => {
    expect(isProductAllowed('qingsys')).toBe(true);
    expect(isProductAllowed('myledger')).toBe(true);
    expect(isProductAllowed('agentcue')).toBe(true);
  });

  it('rejects unknown products', () => {
    expect(isProductAllowed('unknown-product')).toBe(false);
  });

  it('rejects disabled products via registry lookup', () => {
    vi.spyOn(products, 'getProductById').mockImplementation((id) => {
      if (id === DISABLED_PRODUCT_ID) return disabledProductFixture;
      return products.PRODUCTS.find((p) => p.id === id);
    });
    expect(isProductAllowed(DISABLED_PRODUCT_ID)).toBe(false);
    expect(isCategoryAllowed(DISABLED_PRODUCT_ID, 'bug')).toBe(false);
  });

  it('validates categories per product', () => {
    expect(isCategoryAllowed('myledger', 'bug')).toBe(true);
    expect(isCategoryAllowed('agentcue', 'feature')).toBe(true);
    expect(isCategoryAllowed('myledger', 'invalid')).toBe(false);
    expect(isCategoryAllowed('nope', 'bug')).toBe(false);
  });

  it('exposes registry entries', () => {
    expect(getProductById('qingsys')?.enabled).toBe(true);
    expect(getProductById('agentcue')?.name.en).toBe('AgentCue');
  });
});