import { describe, expect, it } from 'vitest';
import { isValidContactEmail } from '../src/shared/email';
import { parseJsonFeedbackFields } from '../src/shared/validation';

describe('isValidContactEmail', () => {
  it('allows empty contact', () => {
    expect(isValidContactEmail('')).toBe(true);
    expect(isValidContactEmail('   ')).toBe(true);
  });

  it('allows valid emails', () => {
    expect(isValidContactEmail('name@example.com')).toBe(true);
  });

  it('rejects invalid emails', () => {
    expect(isValidContactEmail('abc')).toBe(false);
    expect(isValidContactEmail('a@')).toBe(false);
  });
});

describe('parseJsonFeedbackFields contact email', () => {
  const base = {
    product_id: 'myledger',
    category: 'bug',
    title: 'T',
    content: 'Body',
    locale: 'zh',
    formDurationMs: 3000,
  };

  it('rejects invalid email in API payload', () => {
    const r = parseJsonFeedbackFields({ ...base, contact: 'not-an-email' });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors.some((e) => e.field === 'contact')).toBe(true);
    }
  });
});