import { dispatchFeedbackNotifications } from '../_lib/notifications/dispatch';
import { checkAllowedOrigin, getClientIp, jsonResponse, readBodyWithLimit } from '../_lib/http';
import { countLast24Hours, countRecentByIp, getDailyGlobalLimit, hasRecentDuplicate } from '../_lib/rate-limit';
import { verifyTurnstile } from '../_lib/turnstile';
import { MAX_BODY_BYTES, parseJsonFeedbackFields } from '../../src/shared/validation';
import { computeDedupeHash, computeIpHash, generateFakeTicketCode, generateTicketCode } from '../../src/shared/utils';

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { request, env } = context;

  const contentType = request.headers.get('Content-Type') ?? '';
  if (!contentType.toLowerCase().includes('application/json')) {
    return jsonResponse({ ok: false, error: 'invalid_content_type' }, 415);
  }

  const bodyRead = await readBodyWithLimit(request, MAX_BODY_BYTES);
  if (!bodyRead.ok) {
    return jsonResponse({ ok: false, error: 'payload_too_large' }, 413);
  }

  if (!checkAllowedOrigin(request, env.ALLOWED_ORIGINS)) {
    return jsonResponse({ ok: false, error: 'origin_forbidden' }, 403);
  }

  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(bodyRead.text) as Record<string, unknown>;
  } catch {
    return jsonResponse({ ok: false, error: 'invalid_json' }, 400);
  }

  const website = typeof raw.website === 'string' ? raw.website.trim() : '';
  if (website) {
    const ticketCode = await generateFakeTicketCode();
    return jsonResponse({ ok: true, ticketCode }, 200);
  }

  const parsed = parseJsonFeedbackFields(raw);
  if (!parsed.ok) {
    return jsonResponse({ ok: false, error: 'validation_failed', details: parsed.errors }, 400);
  }

  const formDurationMs = parsed.data.formDurationMs;
  // Low-cost anti-script tripwire; not the only security boundary.
  if (Number.isFinite(formDurationMs) && formDurationMs < 2000) {
    return jsonResponse({ ok: false, error: 'form_too_fast' }, 400);
  }

  const turnstileToken = typeof raw.turnstileToken === 'string' ? raw.turnstileToken : '';
  const ip = getClientIp(request);
  const turnstile = await verifyTurnstile(env, turnstileToken, ip);
  if (!turnstile.ok) {
    return jsonResponse({ ok: false, error: turnstile.error ?? 'turnstile_failed' }, turnstile.status);
  }

  const devBypass = env.TURNSTILE_DEV_BYPASS === 'true';
  const salt = env.IP_HASH_SALT;
  if (!salt && !devBypass) {
    return jsonResponse({ ok: false, error: 'ip_hash_not_configured' }, 500);
  }
  const ipHash = await computeIpHash(ip, salt ?? 'local-dev-only');

  const dedupeHash = await computeDedupeHash(parsed.data.product_id, parsed.data.content);

  const recentIpCount = await countRecentByIp(env.FEEDBACK_DB, ipHash);
  if (recentIpCount >= 5) {
    return jsonResponse({ ok: false, error: 'rate_limited' }, 429);
  }

  if (await hasRecentDuplicate(env.FEEDBACK_DB, ipHash, dedupeHash)) {
    return jsonResponse({ ok: false, error: 'duplicate_submission' }, 409);
  }

  const dailyCount = await countLast24Hours(env.FEEDBACK_DB);
  if (dailyCount >= getDailyGlobalLimit(env)) {
    return jsonResponse({ ok: false, error: 'service_busy' }, 503);
  }

  const now = new Date().toISOString();
  const ticketCode = await generateTicketCode();
  const ua = (request.headers.get('User-Agent') ?? '').slice(0, 200);

  try {
    await env.FEEDBACK_DB.prepare(
      `INSERT INTO feedback_submissions (
        ticket_code, product_id, product_version, category, platform, locale,
        title, content, contact, status, ip_hash, dedupe_hash, user_agent,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', ?, ?, ?, ?, ?)`,
    )
      .bind(
        ticketCode,
        parsed.data.product_id,
        parsed.data.product_version || null,
        parsed.data.category,
        parsed.data.platform || null,
        parsed.data.locale,
        parsed.data.title,
        parsed.data.content,
        parsed.data.contact || null,
        ipHash,
        dedupeHash,
        ua || null,
        now,
        now,
      )
      .run();
  } catch (e) {
    console.error('d1_insert_failed', e);
    return jsonResponse({ ok: false, error: 'persist_failed' }, 500);
  }

  context.waitUntil(
    dispatchFeedbackNotifications(
      {
        ticketCode,
        productId: parsed.data.product_id,
        category: parsed.data.category,
        title: parsed.data.title,
        content: parsed.data.content,
      },
      env,
    ),
  );

  return jsonResponse({ ok: true, ticketCode }, 201);
};