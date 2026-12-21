import type { FeedbackNotificationEvent, NotificationAdapter, NotificationContext } from './types';
import { formatNotificationBody } from './types';

const NOTIFY_TIMEOUT_MS = 5000;

async function fetchWithTimeout(url: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), NOTIFY_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function buildFeishu(text: string): object {
  return { msg_type: 'text', content: { text } };
}

function buildWecom(text: string): object {
  return { msgtype: 'text', text: { content: text } };
}

function buildDiscord(text: string): object {
  return { content: text };
}

export const webhookAdapter: NotificationAdapter = {
  id: 'webhook',

  isEnabled(env: Env): boolean {
    return Boolean(env.NOTIFY_WEBHOOK_URL?.trim());
  },

  async send(event: FeedbackNotificationEvent, env: Env, ctx: NotificationContext): Promise<void> {
    const url = env.NOTIFY_WEBHOOK_URL!.trim();
    const format = (env.NOTIFY_WEBHOOK_FORMAT ?? 'generic').toLowerCase();
    const text = formatNotificationBody(event, ctx.productName);

    let body: object | string;
    switch (format) {
      case 'feishu':
        body = buildFeishu(text);
        break;
      case 'wecom':
        body = buildWecom(text);
        break;
      case 'discord':
        body = buildDiscord(text);
        break;
      default:
        body = text;
    }

    const res = await fetchWithTimeout(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    });
    if (!res.ok) {
      throw new Error(`webhook_status_${res.status}`);
    }
  },
};