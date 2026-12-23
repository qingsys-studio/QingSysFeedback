import { getEnabledProducts, getProductById } from './products';
import type { Locale } from './types';
import { sanitizeContextField } from './utils';

export const CONTEXT_FIELD_MAX = 40;

function firstPresent(query: URLSearchParams, keys: readonly string[]): string | null {
  for (const key of keys) {
    const value = query.get(key);
    if (value != null && value.trim() !== '') return value;
  }
  return null;
}

export function resolveQueryProduct(raw: string | null | undefined): {
  queryProduct: string;
  productId: string;
  queryProductValid: boolean;
} {
  const queryProduct = raw?.trim() ?? '';
  const fallback = getEnabledProducts()[0]?.id ?? '';
  const queryProductValid = Boolean(queryProduct && getProductById(queryProduct)?.enabled);
  return {
    queryProduct,
    productId: queryProductValid ? queryProduct : fallback,
    queryProductValid,
  };
}

export function readQueryLocale(raw: string | null | undefined): Locale | null {
  const lang = raw?.trim() ?? '';
  if (lang === 'zh' || lang === 'en') return lang;
  return null;
}

export function readQueryContext(query: URLSearchParams): {
  productVersion: string;
  platform: string;
} {
  return {
    productVersion: sanitizeContextField(firstPresent(query, ['version', 'ver']), CONTEXT_FIELD_MAX),
    platform: sanitizeContextField(firstPresent(query, ['platform', 'os']), CONTEXT_FIELD_MAX),
  };
}
