import { afterEach, describe, expect, it, vi } from 'vitest';
import { dispatchFeedbackNotifications } from '../functions/_lib/notifications/dispatch';
import { formatNotificationBody, sanitizeNotificationText } from '../functions/_lib/notifications/types';

const sampleEvent = {
  ticketCode: 'FB-202601-ABCD',
  productId: 'myledger',
  category: 'bug',
  title: 'Title',
  content: 'Body',
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('dispatchFeedbackNotifications', () => {
  it('silent no-op when no adapter is enabled', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    await dispatchFeedbackNotifications(sampleEvent, {} as Env);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('continues other adapters when one adapter fails', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = String(input);
      if (url.includes('example.com/hook')) {
        return Promise.reject(new Error('webhook_down'));
      }
      return Promise.resolve(new Response('ok', { status: 200 }));
    });

    await dispatchFeedbackNotifications(sampleEvent, {
      NOTIFY_WEBHOOK_URL: 'https://example.com/hook',
      NOTIFY_WEBHOOK_FORMAT: 'generic',
      TELEGRAM_BOT_TOKEN: 'bot-token',
      TELEGRAM_CHAT_ID: 'chat-1',
    } as Env);

    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });
});

describe('notification text sanitization', () => {
  it('truncates body snippet to 150 characters in formatted message', () => {
    const long = 'z'.repeat(300);
    const text = formatNotificationBody({ ...sampleEvent, content: long }, 'myLedger');
    const lines = text.split('\n');
    const snippet = lines[lines.length - 1] ?? '';
    expect(snippet.length).toBeLessThanOrEqual(150);
    expect(sanitizeNotificationText(long, 150).length).toBe(150);
  });
});