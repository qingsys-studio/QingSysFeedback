import type { FeedbackCategory } from './products';

export type { FeedbackCategory };

export const FEEDBACK_STATUSES = ['new', 'triaged', 'done', 'spam', 'archived'] as const;
export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number];

export const LOCALES = ['zh', 'en'] as const;
export type Locale = (typeof LOCALES)[number];

export interface FeedbackSubmissionPayload {
  product_id: string;
  category: FeedbackCategory;
  title: string;
  content: string;
  contact?: string;
  product_version?: string;
  platform?: string;
  locale: Locale;
  turnstileToken: string;
  formDurationMs: number;
  /** Honeypot — must be empty for real submissions */
  website?: string;
}

export interface FeedbackRow {
  id: number;
  ticket_code: string;
  product_id: string;
  product_version: string | null;
  category: string;
  platform: string | null;
  locale: string;
  title: string;
  content: string;
  contact: string | null;
  status: FeedbackStatus;
  ip_hash: string;
  dedupe_hash: string;
  user_agent: string | null;
  internal_note: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdminListResponse {
  items: FeedbackRow[];
  page: number;
  pageSize: number;
  total: number;
  statusCounts: Record<FeedbackStatus, number>;
}