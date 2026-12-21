import { afterEach, describe, expect, it, vi } from 'vitest';
import { verifyTurnstile } from '../functions/_lib/turnstile';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('verifyTurnstile fail-closed', () => {
  it('returns 500 when secret missing', async () => {
    const r = await verifyTurnstile({} as Env, 'token', '1.1.1.1');
    expect(r.ok).toBe(false);
    expect(r.status).toBe(500);
  });

  it('allows dev bypass', async () => {
    const r = await verifyTurnstile({ TURNSTILE_DEV_BYPASS: 'true' } as Env, '', '1.1.1.1');
    expect(r.ok).toBe(true);
  });

  it('rejects failed siteverify', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ success: false }), { status: 200 }),
    );
    const r = await verifyTurnstile({ TURNSTILE_SECRET_KEY: 'sec' } as Env, 'tok', '1.1.1.1');
    expect(r.ok).toBe(false);
    expect(r.status).toBe(403);
  });

  it('validates action when present', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ success: true, action: 'wrong' }), { status: 200 }),
    );
    const r = await verifyTurnstile({ TURNSTILE_SECRET_KEY: 'sec' } as Env, 'tok', '1.1.1.1');
    expect(r.ok).toBe(false);
    expect(r.error).toBe('turnstile_action');
  });
});