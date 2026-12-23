import { describe, expect, it } from 'vitest';
import { detectLocale } from '../src/i18n/messages';
import { PRODUCTS } from '../src/shared/products';
import { readQueryContext, readQueryLocale, resolveQueryProduct } from '../src/shared/submitQuery';

describe('PRODUCTS registry ids', () => {
  it('exposes the exact product ids', () => {
    expect(PRODUCTS.map((p) => p.id)).toEqual(['qingsys', 'myledger', 'agentcue']);
  });
});

describe('resolveQueryProduct', () => {
  it('selects a valid enabled product id', () => {
    expect(resolveQueryProduct('myledger')).toEqual({
      queryProduct: 'myledger',
      productId: 'myledger',
      queryProductValid: true,
    });
    expect(resolveQueryProduct(' agentcue ')).toMatchObject({
      productId: 'agentcue',
      queryProductValid: true,
    });
  });

  it('falls back to the default product for invalid ids', () => {
    expect(resolveQueryProduct('not-exist')).toEqual({
      queryProduct: 'not-exist',
      productId: 'qingsys',
      queryProductValid: false,
    });
    expect(resolveQueryProduct('')).toMatchObject({
      productId: 'qingsys',
      queryProductValid: false,
    });
  });
});

describe('readQueryContext', () => {
  it('reads version and platform query params', () => {
    const query = new URLSearchParams('version=1.2.3&platform=windows');
    expect(readQueryContext(query)).toEqual({
      productVersion: '1.2.3',
      platform: 'windows',
    });
  });

  it('prefers version/platform over ver/os aliases', () => {
    const query = new URLSearchParams('version=2.0.0&ver=1.0.0&platform=macos&os=win');
    expect(readQueryContext(query)).toEqual({
      productVersion: '2.0.0',
      platform: 'macos',
    });
  });

  it('falls back to ver and os aliases', () => {
    const query = new URLSearchParams('ver=0.9.1&os=linux');
    expect(readQueryContext(query)).toEqual({
      productVersion: '0.9.1',
      platform: 'linux',
    });
  });

  it('sanitizes and truncates context fields', () => {
    const query = new URLSearchParams(`version=${'v'.repeat(50)}&platform=win\u0001dows`);
    const ctx = readQueryContext(query);
    expect(ctx.productVersion).toHaveLength(40);
    expect(ctx.platform).toBe('windows');
  });
});

describe('readQueryLocale / detectLocale', () => {
  it('accepts zh and en', () => {
    expect(readQueryLocale('zh')).toBe('zh');
    expect(readQueryLocale(' en ')).toBe('en');
    expect(detectLocale('zh', 'en-US')).toBe('zh');
    expect(detectLocale('en', 'zh-CN')).toBe('en');
  });

  it('ignores invalid lang values', () => {
    expect(readQueryLocale('fr')).toBeNull();
    expect(readQueryLocale('')).toBeNull();
    expect(detectLocale('fr', 'zh-CN')).toBe('zh');
    expect(detectLocale(null, 'en-US')).toBe('en');
  });
});
