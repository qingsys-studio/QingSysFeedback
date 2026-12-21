interface Env {
  ASSETS?: { fetch: typeof fetch };
  FEEDBACK_DB: D1Database;
  IP_HASH_SALT?: string;
  TURNSTILE_SECRET_KEY?: string;
  TURNSTILE_HOSTNAMES?: string;
  TURNSTILE_DEV_BYPASS?: string;
  CF_ACCESS_TEAM_DOMAIN?: string;
  CF_ACCESS_AUD?: string;
  ADMIN_DEV_BYPASS?: string;
  ALLOWED_ORIGINS?: string;
  DAILY_GLOBAL_LIMIT?: string;
  NOTIFY_WEBHOOK_URL?: string;
  NOTIFY_WEBHOOK_FORMAT?: string;
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_CHAT_ID?: string;
}