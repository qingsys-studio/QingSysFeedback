import { verifyAccessJwt } from '../../../_lib/access-auth';
import { jsonResponse, readBodyWithLimit } from '../../../_lib/http';
import { isValidStatus, MAX_BODY_BYTES } from '../../../../src/shared/validation';
import { stripControlChars, truncate } from '../../../../src/shared/utils';

export const onRequestPatch: PagesFunction<Env> = async (context) => {
  const auth = await verifyAccessJwt(context.env, context.request);
  if (!auth.ok) {
    return jsonResponse({ ok: false, error: auth.error }, auth.status);
  }

  const idRaw = context.params.id;
  const id = Number(idRaw);
  if (!Number.isInteger(id) || id < 1) {
    return jsonResponse({ ok: false, error: 'invalid_id' }, 400);
  }

  const bodyRead = await readBodyWithLimit(context.request, MAX_BODY_BYTES);
  if (!bodyRead.ok) {
    return jsonResponse({ ok: false, error: 'payload_too_large' }, 413);
  }

  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(bodyRead.text) as Record<string, unknown>;
  } catch {
    return jsonResponse({ ok: false, error: 'invalid_json' }, 400);
  }

  const updates: string[] = [];
  const binds: unknown[] = [];

  if (raw.status !== undefined) {
    const status = typeof raw.status === 'string' ? raw.status.trim() : '';
    if (!isValidStatus(status)) {
      return jsonResponse({ ok: false, error: 'invalid_status' }, 400);
    }
    updates.push('status = ?');
    binds.push(status);
  }

  if (raw.internal_note !== undefined) {
    let note = typeof raw.internal_note === 'string' ? stripControlChars(raw.internal_note) : '';
    if (note.length > 1000) note = truncate(note, 1000);
    updates.push('internal_note = ?');
    binds.push(note || null);
  }

  if (!updates.length) {
    return jsonResponse({ ok: false, error: 'nothing_to_update' }, 400);
  }

  const now = new Date().toISOString();
  updates.push('updated_at = ?');
  binds.push(now, id);

  const result = await context.env.FEEDBACK_DB.prepare(
    `UPDATE feedback_submissions SET ${updates.join(', ')} WHERE id = ?`,
  )
    .bind(...binds)
    .run();

  if (!result.meta.changes) {
    return jsonResponse({ ok: false, error: 'not_found' }, 404);
  }

  const row = await context.env.FEEDBACK_DB.prepare('SELECT * FROM feedback_submissions WHERE id = ?')
    .bind(id)
    .first();

  return jsonResponse({ ok: true, item: row }, 200);
};