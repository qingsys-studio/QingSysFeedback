import { verifyAccessJwt } from '../../_lib/access-auth';
import { jsonResponse } from '../../_lib/http';
import { FEEDBACK_STATUSES, type AdminListResponse, type FeedbackRow, type FeedbackStatus } from '../../../src/shared/types';
import { isProductAllowed } from '../../../src/shared/products';

function parsePositiveInt(value: string | null, fallback: number, max?: number): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 1) return fallback;
  const i = Math.floor(n);
  if (max !== undefined) return Math.min(i, max);
  return i;
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const auth = await verifyAccessJwt(context.env, context.request);
  if (!auth.ok) {
    return jsonResponse({ ok: false, error: auth.error }, auth.status);
  }

  const url = new URL(context.request.url);
  const productId = url.searchParams.get('product_id')?.trim() ?? '';
  const status = url.searchParams.get('status')?.trim() ?? '';
  const category = url.searchParams.get('category')?.trim() ?? '';
  const q = url.searchParams.get('q')?.trim() ?? '';
  const page = parsePositiveInt(url.searchParams.get('page'), 1);
  const pageSize = parsePositiveInt(url.searchParams.get('pageSize'), 20, 100);
  const offset = (page - 1) * pageSize;

  const where: string[] = ['1=1'];
  const binds: unknown[] = [];

  if (productId) {
    if (!isProductAllowed(productId)) {
      return jsonResponse({ ok: false, error: 'invalid_product' }, 400);
    }
    where.push('product_id = ?');
    binds.push(productId);
  }
  if (status) {
    if (!(FEEDBACK_STATUSES as readonly string[]).includes(status)) {
      return jsonResponse({ ok: false, error: 'invalid_status' }, 400);
    }
    where.push('status = ?');
    binds.push(status);
  }
  if (category) {
    where.push('category = ?');
    binds.push(category);
  }
  if (q) {
    where.push('(ticket_code LIKE ? OR title LIKE ? OR content LIKE ?)');
    const like = `%${q}%`;
    binds.push(like, like, like);
  }

  const whereSql = where.join(' AND ');

  const countRow = await context.env.FEEDBACK_DB.prepare(
    `SELECT COUNT(*) AS total FROM feedback_submissions WHERE ${whereSql}`,
  )
    .bind(...binds)
    .first<{ total: number }>();

  const items = await context.env.FEEDBACK_DB.prepare(
    `SELECT * FROM feedback_submissions WHERE ${whereSql} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
  )
    .bind(...binds, pageSize, offset)
    .all<FeedbackRow>();

  const statusCounts = Object.fromEntries(FEEDBACK_STATUSES.map((s) => [s, 0])) as Record<FeedbackStatus, number>;
  const stats = await context.env.FEEDBACK_DB.prepare(
    'SELECT status, COUNT(*) AS c FROM feedback_submissions GROUP BY status',
  ).all<{ status: string; c: number }>();

  for (const row of stats.results ?? []) {
    if ((FEEDBACK_STATUSES as readonly string[]).includes(row.status)) {
      statusCounts[row.status as FeedbackStatus] = row.c;
    }
  }

  const body: AdminListResponse & { ok: true } = {
    ok: true,
    items: items.results ?? [],
    page,
    pageSize,
    total: countRow?.total ?? 0,
    statusCounts,
  };

  return jsonResponse(body, 200);
};