import { afterEach, describe, expect, it, vi } from 'vitest';
import { sendFeedbackNotification } from '../functions/_lib/notify';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('sendFeedbackNotification', () => {
  it('no-ops when no channel configured', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    await sendFeedbackNotification({} as Env, {
      ticketCode: 'FB-202601-ABCD',
      productId: 'myledger',
      category: 'bug',
      title: 'T',
      content: 'c',
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('truncates content in webhook payload', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('ok'));
    await sendFeedbackNotification(
      {
        NOTIFY_WEBHOOK_URL: 'https://example.com/hook',
        NOTIFY_WEBHOOK_FORMAT: 'generic',
      } as Env,
      {
        ticketCode: 'FB-1',
        productId: 'myledger',
        category: 'bug',
        title: 'Title',
        content: 'z'.repeat(300),
      },
    );
    expect(fetchSpy).toHaveBeenCalledOnce();
    const init = fetchSpy.mock.calls[0]![1] as RequestInit;
    const body = String(init.body);
    expect(body.length).toBeLessThan(400);
  });
});