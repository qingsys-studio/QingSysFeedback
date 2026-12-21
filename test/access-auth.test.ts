import { describe, expect, it } from 'vitest';
import { verifyAccessJwt } from '../functions/_lib/access-auth';

describe('verifyAccessJwt fail-closed', () => {
  it('returns 500 when access env missing', async () => {
    const r = await verifyAccessJwt({} as Env, new Request('https://x'));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.status).toBe(500);
  });

  it('returns 401 when jwt header missing', async () => {
    const r = await verifyAccessJwt(
      { CF_ACCESS_TEAM_DOMAIN: 'team.cloudflareaccess.com', CF_ACCESS_AUD: 'aud' } as Env,
      new Request('https://x'),
    );
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.status).toBe(401);
  });

  it('allows admin dev bypass', async () => {
    const r = await verifyAccessJwt({ ADMIN_DEV_BYPASS: 'true' } as Env, new Request('https://x'));
    expect(r.ok).toBe(true);
  });
});