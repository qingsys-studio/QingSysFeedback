/** Default feedback categories for products that do not override. */
export const DEFAULT_CATEGORIES = ['bug', 'feature', 'question', 'other'] as const;

export type FeedbackCategory = (typeof DEFAULT_CATEGORIES)[number];

export interface ProductEntry {
  id: string;
  name: { zh: string; en: string };
  enabled: boolean;
  allowedCategories: readonly FeedbackCategory[];
  homepageUrl?: string;
  notifyTag?: string;
  /** Optional per-product channel filter (adapter ids); empty = use all globally enabled adapters */
  notifyChannels?: readonly string[];
}

/**
 * Single source of truth for product whitelist (frontend + Pages Functions).
 *
 * To add a new product:
 * 1. Append an entry below with a unique `id`, localized `name`, and `enabled: true`.
 * 2. Optionally set `homepageUrl` / `notifyTag` / custom `allowedCategories`.
 * 3. Redeploy — backend rejects unknown `product_id` automatically.
 */
export const PRODUCTS: readonly ProductEntry[] = [
  {
    id: 'qingsys',
    name: { zh: 'QingSys', en: 'QingSys' },
    enabled: true,
    allowedCategories: DEFAULT_CATEGORIES,
    homepageUrl: 'https://qingsys.com',
    notifyTag: 'qingsys',
  },
  {
    id: 'myledger',
    name: { zh: 'myLedger', en: 'myLedger' },
    enabled: true,
    allowedCategories: DEFAULT_CATEGORIES,
    homepageUrl: 'https://myledger.app',
    notifyTag: 'myledger',
  },
  {
    id: 'agentcue',
    name: { zh: 'AgentCue', en: 'AgentCue' },
    enabled: true,
    allowedCategories: DEFAULT_CATEGORIES,
    notifyTag: 'agentcue',
  },
] as const;

const productMap = new Map(PRODUCTS.map((p) => [p.id, p]));

export function getProductById(id: string): ProductEntry | undefined {
  return productMap.get(id);
}

export function getEnabledProducts(): ProductEntry[] {
  return PRODUCTS.filter((p) => p.enabled);
}

export function isProductAllowed(id: string): boolean {
  const p = getProductById(id);
  return Boolean(p?.enabled);
}

export function isCategoryAllowed(productId: string, category: string): boolean {
  const p = getProductById(productId);
  if (!p?.enabled) return false;
  return (p.allowedCategories as readonly string[]).includes(category);
}