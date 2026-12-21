import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRequestPost } from '../functions/api/feedback';
import * as products from '../src/shared/products';
import { DISABLED_PRODUCT_ID, disabledProductFixture } from './helpers/disabled-product';
import { createMockD1 } from './helpers/mock-d1';
import { makeFeedbackContext } from './helpers/pages-context';

afterEach(() => {
  vi.restoreAllMocks();
});

const validBody = {
  product_id: 'myledger',
  category: 'bug',
  title: 'Test',
  content: 'Example feedback body',
  locale: 'zh',
  turnstileToken: 'dev',
  formDurationMs: 8000,
  website: '',
};

describe('POST /api/feedback', () => {
  it('returns 413 for oversized payload', async () => {
    const big = 'x'.repeat(20_000);
    const request = new Request('https://feedback.qingsys.com/api/feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': String(big.length) },
      body: big,
    });
    const res = await onRequestPost({
      request,
      env: { FEEDBACK_DB: createMockD1() } as unknown as Env,
      functionPath: '/api/feedback',
      params: {},
      data: {},
      plugins: {},
      waitUntil: () => {},
      passThroughOnException: () => {},
      next: async () => new Response(),
    } as unknown as Parameters<typeof onRequestPost>[0]);
    expect(res.status).toBe(413);
  });

  it('honeypot returns 200 fake ticket without insert', async () => {
    const { context, db } = makeFeedbackContext({ ...validBody, website: 'http://spam.test' });
    const res = await onRequestPost(context);
    expect(res.status).toBe(200);
    const json = (await res.json()) as { ticketCode: string };
    expect(json.ticketCode).toMatch(/^FB-/);
    expect(db.calls.some((c) => /INSERT/i.test(c.sql))).toBe(false);
  });

  it('rejects formDurationMs under 2000ms', async () => {
    const { context } = makeFeedbackContext({ ...validBody, formDurationMs: 500 });
    const res = await onRequestPost(context);
    expect(res.status).toBe(400);
    const json = (await res.json()) as { error: string };
    expect(json.error).toBe('form_too_fast');
  });

  it('returns 429 when ip rate limit exceeded', async () => {
    const { context } = makeFeedbackContext(validBody, {}, { countByIp: 5 });
    const res = await onRequestPost(context);
    expect(res.status).toBe(429);
  });

  it('returns 409 on duplicate dedupe hash', async () => {
    const { context } = makeFeedbackContext(validBody, {}, { hasDuplicate: true });
    const res = await onRequestPost(context);
    expect(res.status).toBe(409);
  });

  it('returns 503 when daily global limit reached', async () => {
    const { context } = makeFeedbackContext(validBody, { DAILY_GLOBAL_LIMIT: '10' }, { dailyCount: 10 });
    const res = await onRequestPost(context);
    expect(res.status).toBe(503);
  });

  it('creates feedback and schedules notification', async () => {
    const { context, db, waitUntilTasks } = makeFeedbackContext(validBody);
    const res = await onRequestPost(context);
    expect(res.status).toBe(201);
    expect(db.calls.some((c) => /INSERT INTO feedback_submissions/i.test(c.sql))).toBe(true);
    await Promise.all(waitUntilTasks);
  });

  it('accepts agentcue product_id', async () => {
    const { context, db, waitUntilTasks } = makeFeedbackContext({ ...validBody, product_id: 'agentcue' });
    const res = await onRequestPost(context);
    expect(res.status).toBe(201);
    expect(db.calls.some((c) => /INSERT INTO feedback_submissions/i.test(c.sql))).toBe(true);
    await Promise.all(waitUntilTasks);
  });

  it('rejects disabled product and does not insert', async () => {
    vi.spyOn(products, 'getProductById').mockImplementation((id) => {
      if (id === DISABLED_PRODUCT_ID) return disabledProductFixture;
      return products.PRODUCTS.find((p) => p.id === id);
    });
    const { context, db } = makeFeedbackContext({ ...validBody, product_id: DISABLED_PRODUCT_ID });
    const res = await onRequestPost(context);
    expect(res.status).toBe(400);
    expect(db.calls.some((c) => /INSERT/i.test(c.sql))).toBe(false);
  });

  it('fail-closed without IP_HASH_SALT when dev bypass off', async () => {
    const { context } = makeFeedbackContext(validBody, {
      IP_HASH_SALT: undefined,
      TURNSTILE_DEV_BYPASS: undefined,
      TURNSTILE_SECRET_KEY: 'k',
    });
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ success: true }), { status: 200 }));
    const res = await onRequestPost(context);
    expect(res.status).toBe(500);
  });
});