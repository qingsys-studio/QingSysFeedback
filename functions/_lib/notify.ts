import { dispatchFeedbackNotifications } from './notifications/dispatch';
import type { FeedbackNotificationEvent } from './notifications/types';

/** @deprecated Use FeedbackNotificationEvent from notifications/types */
export type NotifyPayload = FeedbackNotificationEvent;

/** Back-compat shim — prefer `dispatchFeedbackNotifications`. */
export async function sendFeedbackNotification(env: Env, payload: NotifyPayload): Promise<void> {
  await dispatchFeedbackNotifications(payload, env);
}

export { dispatchFeedbackNotifications } from './notifications/dispatch';
export type { FeedbackNotificationEvent } from './notifications/types';