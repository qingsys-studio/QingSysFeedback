import type { FeedbackNotificationEvent, NotificationAdapter, NotificationContext } from './types';
import { formatNotificationBody } from './types';

const NOTIFY_TIMEOUT_MS = 5000;

async function fetchWithTimeout(url: string): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), NOTIFY_TIMEOUT_MS);
  try {
    return await fetch(url, { method: 'GET', signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export const telegramAdapter: NotificationAdapter = {
  id: 'telegram',

  isEnabled(env: Env): boolean {
    return Boolean(env.TELEGRAM_BOT_TOKEN?.trim() && env.TELEGRAM_CHAT_ID?.trim());
  },

  async send(event: FeedbackNotificationEvent, env: Env, ctx: NotificationContext): Promise<void> {
    const text = encodeURIComponent(formatNotificationBody(event, ctx.productName));
    const url = `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage?chat_id=${encodeURIComponent(env.TELEGRAM_CHAT_ID!)}&text=${text}`;
    const res = await fetchWithTimeout(url);
    if (!res.ok) {
      throw new Error(`telegram_status_${res.status}`);
    }
  },
};