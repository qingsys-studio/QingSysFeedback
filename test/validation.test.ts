import { describe, expect, it } from 'vitest';
import { checkPayloadByteLimit, parseJsonFeedbackFields } from '../src/shared/validation';

const base = {
  product_id: 'myledger',
  category: 'bug',
  title: 'Title',
  content: 'Body text',
  locale: 'zh',
  formDurationMs: 5000,
};

describe('parseJsonFeedbackFields', () => {
  it('accepts valid payload', () => {
    const r = parseJsonFeedbackFields(base);
    expect(r.ok).toBe(true);
  });

  it('rejects unknown product', () => {
    const r = parseJsonFeedbackFields({ ...base, product_id: 'evil' });
    expect(r.ok).toBe(false);
  });

  it('rejects invalid category', () => {
    const r = parseJsonFeedbackFields({ ...base, category: 'marketing' });
    expect(r.ok).toBe(false);
  });

  it('strips control characters', () => {
    const r = parseJsonFeedbackFields({ ...base, title: 'Hi\u0007There' });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.data.title).toBe('HiThere');
  });

  it('rejects overlong title', () => {
    const r = parseJsonFeedbackFields({ ...base, title: 'x'.repeat(121) });
    expect(r.ok).toBe(false);
  });
});

describe('payload byte limit', () => {
  it('flags payloads over 16KB', () => {
    expect(checkPayloadByteLimit(16 * 1024)).toBe(true);
    expect(checkPayloadByteLimit(16 * 1024 + 1)).toBe(false);
  });
});