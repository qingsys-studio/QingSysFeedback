-- Cloudflare D1 (SQLite) schema for qingsys-feedback

CREATE TABLE IF NOT EXISTS feedback_submissions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ticket_code TEXT NOT NULL UNIQUE,
  product_id TEXT NOT NULL,
  product_version TEXT,
  category TEXT NOT NULL,
  platform TEXT,
  locale TEXT NOT NULL DEFAULT 'zh',
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  contact TEXT,
  status TEXT NOT NULL DEFAULT 'new',
  ip_hash TEXT NOT NULL,
  dedupe_hash TEXT NOT NULL,
  user_agent TEXT,
  internal_note TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_feedback_product_status_created
  ON feedback_submissions (product_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_feedback_status_created
  ON feedback_submissions (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_feedback_ip_created
  ON feedback_submissions (ip_hash, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_feedback_dedupe_created
  ON feedback_submissions (dedupe_hash, created_at DESC);