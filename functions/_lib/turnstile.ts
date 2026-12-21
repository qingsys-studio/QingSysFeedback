export interface TurnstileVerifyResult {
  ok: boolean;
  status: number;
  error?: string;
}

interface SiteverifyResponse {
  success: boolean;
  hostname?: string;
  action?: string;
  'error-codes'?: string[];
}

export async function verifyTurnstile(
  env: Env,
  token: string,
  remoteIp: string,
): Promise<TurnstileVerifyResult> {
  if (env.TURNSTILE_DEV_BYPASS === 'true') {
    return { ok: true, status: 200 };
  }

  const secret = env.TURNSTILE_SECRET_KEY;
  if (!secret) {
    return { ok: false, status: 500, error: 'turnstile_not_configured' };
  }

  if (!token?.trim()) {
    return { ok: false, status: 400, error: 'turnstile_missing' };
  }

  const form = new URLSearchParams();
  form.set('secret', secret);
  form.set('response', token);
  form.set('remoteip', remoteIp);

  let data: SiteverifyResponse;
  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
    });
    data = (await res.json()) as SiteverifyResponse;
  } catch {
    return { ok: false, status: 502, error: 'turnstile_upstream' };
  }

  if (!data.success) {
    return { ok: false, status: 403, error: 'turnstile_failed' };
  }

  if (env.TURNSTILE_HOSTNAMES?.trim()) {
    const allowed = env.TURNSTILE_HOSTNAMES.split(',').map((h) => h.trim().toLowerCase()).filter(Boolean);
    const host = data.hostname?.toLowerCase();
    if (host && allowed.length && !allowed.includes(host)) {
      return { ok: false, status: 403, error: 'turnstile_hostname' };
    }
  }

  if (data.action && data.action !== 'feedback_submit') {
    return { ok: false, status: 403, error: 'turnstile_action' };
  }

  return { ok: true, status: 200 };
}