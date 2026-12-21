const TEN_MINUTES_MS = 10 * 60 * 1000;

function isoMinutesAgo(minutes: number): string {
  return new Date(Date.now() - minutes * 60 * 1000).toISOString();
}

function isoHoursAgo(hours: number): string {
  return new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();
}

export async function countRecentByIp(db: D1Database, ipHash: string): Promise<number> {
  const since = isoMinutesAgo(10);
  const row = await db
    .prepare('SELECT COUNT(*) AS c FROM feedback_submissions WHERE ip_hash = ? AND created_at >= ?')
    .bind(ipHash, since)
    .first<{ c: number }>();
  return row?.c ?? 0;
}

export async function hasRecentDuplicate(
  db: D1Database,
  ipHash: string,
  dedupeHash: string,
): Promise<boolean> {
  const since = isoMinutesAgo(10);
  const row = await db
    .prepare(
      'SELECT 1 FROM feedback_submissions WHERE ip_hash = ? AND dedupe_hash = ? AND created_at >= ? LIMIT 1',
    )
    .bind(ipHash, dedupeHash, since)
    .first();
  return Boolean(row);
}

export async function countLast24Hours(db: D1Database): Promise<number> {
  const since = isoHoursAgo(24);
  const row = await db
    .prepare('SELECT COUNT(*) AS c FROM feedback_submissions WHERE created_at >= ?')
    .bind(since)
    .first<{ c: number }>();
  return row?.c ?? 0;
}

export function getDailyGlobalLimit(env: Env): number {
  const n = Number(env.DAILY_GLOBAL_LIMIT);
  return Number.isFinite(n) && n > 0 ? n : 500;
}

export { TEN_MINUTES_MS };