import { sanitizeNotificationText } from '../../../src/shared/utils';

export interface FeedbackNotificationEvent {
  ticketCode: string;
  productId: string;
  category: string;
  title: string;
  content: string;
}

export interface NotificationContext {
  productName: string;
}

export interface NotificationAdapter {
  id: string;
  isEnabled(env: Env): boolean;
  send(event: FeedbackNotificationEvent, env: Env, ctx: NotificationContext): Promise<void>;
}

/** Shared plain-text formatter for outbound notifications (≤150 chars per text field). */
export function formatNotificationBody(event: FeedbackNotificationEvent, productName: string): string {
  const snippet = sanitizeNotificationText(event.content, 150);
  const title = sanitizeNotificationText(event.title, 150);
  return `[${event.ticketCode}] ${productName} / ${event.category}\n${title}\n${snippet}`;
}

export { sanitizeNotificationText };