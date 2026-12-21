import { getProductById } from '../../../src/shared/products';
import { notificationAdapters } from './registry';
import type { FeedbackNotificationEvent } from './types';

const NOTIFY_TIMEOUT_MS = 5000;

async function withTimeout<T>(promise: Promise<T>, adapterId: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`notify_timeout_${adapterId}`)), NOTIFY_TIMEOUT_MS);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function dispatchFeedbackNotifications(
  event: FeedbackNotificationEvent,
  env: Env,
): Promise<void> {
  const enabled = notificationAdapters.filter((adapter) => adapter.isEnabled(env));
  if (!enabled.length) return;

  const product = getProductById(event.productId);
  const ctx = { productName: product?.name.zh ?? event.productId };

  const results = await Promise.allSettled(
    enabled.map(async (adapter) => {
      try {
        await withTimeout(adapter.send(event, env, ctx), adapter.id);
      } catch (error) {
        console.error(`notify_adapter_failed`, adapter.id, error);
        throw error;
      }
    }),
  );

  for (const result of results) {
    if (result.status === 'rejected') {
      // Already logged per adapter; do not rethrow — submission response must not depend on notify.
    }
  }
}