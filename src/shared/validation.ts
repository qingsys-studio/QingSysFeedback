import { isValidContactEmail } from './email';
import { isCategoryAllowed, isProductAllowed } from './products';
import { FEEDBACK_STATUSES, LOCALES, type FeedbackSubmissionPayload, type FeedbackStatus } from './types';
import { stripControlChars, truncate } from './utils';

export const MAX_BODY_BYTES = 16 * 1024;

export interface ValidationError {
  field?: string;
  message: string;
}

export interface ParsedFeedbackBody extends Omit<FeedbackSubmissionPayload, 'website' | 'turnstileToken'> {
  contact: string;
  product_version: string;
  platform: string;
}

export function parseJsonFeedbackFields(
  body: Record<string, unknown>,
): { ok: true; data: ParsedFeedbackBody } | { ok: false; errors: ValidationError[] } {
  const errors: ValidationError[] = [];

  const product_id = typeof body.product_id === 'string' ? body.product_id.trim() : '';
  if (!isProductAllowed(product_id)) {
    errors.push({ field: 'product_id', message: 'invalid_product' });
  }

  const category = typeof body.category === 'string' ? body.category.trim() : '';
  if (!product_id || !isCategoryAllowed(product_id, category)) {
    errors.push({ field: 'category', message: 'invalid_category' });
  }

  const localeRaw = typeof body.locale === 'string' ? body.locale.trim() : 'zh';
  const locale = (LOCALES as readonly string[]).includes(localeRaw) ? (localeRaw as 'zh' | 'en') : 'zh';

  let title = typeof body.title === 'string' ? stripControlChars(body.title.trim()) : '';
  if (!title) errors.push({ field: 'title', message: 'required' });
  if (title.length > 120) {
    errors.push({ field: 'title', message: 'too_long' });
    title = truncate(title, 120);
  }

  let content = typeof body.content === 'string' ? stripControlChars(body.content) : '';
  if (!content.trim()) errors.push({ field: 'content', message: 'required' });
  if (content.length > 4000) {
    errors.push({ field: 'content', message: 'too_long' });
    content = truncate(content, 4000);
  }

  let contact = typeof body.contact === 'string' ? stripControlChars(body.contact.trim()) : '';
  if (contact.length > 120) {
    errors.push({ field: 'contact', message: 'too_long' });
    contact = truncate(contact, 120);
  } else if (contact && !isValidContactEmail(contact)) {
    errors.push({ field: 'contact', message: 'invalid_email' });
  }

  let product_version =
    typeof body.product_version === 'string' ? stripControlChars(body.product_version.trim()) : '';
  if (product_version.length > 40) product_version = truncate(product_version, 40);

  let platform = typeof body.platform === 'string' ? stripControlChars(body.platform.trim()) : '';
  if (platform.length > 40) platform = truncate(platform, 40);

  const formDurationMs =
    typeof body.formDurationMs === 'number'
      ? body.formDurationMs
      : typeof body.formDurationMs === 'string'
        ? Number(body.formDurationMs)
        : NaN;

  if (errors.length) return { ok: false, errors };

  return {
    ok: true,
    data: {
      product_id,
      category: category as ParsedFeedbackBody['category'],
      title,
      content,
      contact,
      product_version,
      platform,
      locale,
      formDurationMs,
    },
  };
}

export function isValidStatus(status: string): status is FeedbackStatus {
  return (FEEDBACK_STATUSES as readonly string[]).includes(status);
}

export function checkPayloadByteLimit(rawBytes: number): boolean {
  return rawBytes <= MAX_BODY_BYTES;
}