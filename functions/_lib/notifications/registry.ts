import type { NotificationAdapter } from './types';
import { telegramAdapter } from './telegram';
import { webhookAdapter } from './webhook';

/**
 * Notification adapter registry.
 *
 * To add a channel (e.g. `email`, Resend):
 * 1. Create `functions/_lib/notifications/<channel>.ts` implementing `NotificationAdapter`.
 * 2. Import and append it to `notificationAdapters` below.
 * 3. Document env vars in README — no change to `feedback.ts` required.
 */
export const notificationAdapters: readonly NotificationAdapter[] = [webhookAdapter, telegramAdapter];