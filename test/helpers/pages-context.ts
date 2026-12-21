import type { D1MockHandlers, MockD1Database } from './mock-d1';
import { createMockD1 } from './mock-d1';

type PagesCtx = EventContext<Env, string, Record<string, unknown>>;

export function makeFeedbackContext(
  body: Record<string, unknown>,
  envOverrides: Partial<Env> = {},
  d1Handlers?: D1MockHandlers,
) {
  const db = createMockD1(d1Handlers);
  const waitUntilTasks: Promise<unknown>[] = [];
  const request = new Request('https://feedback.qingsys.com/api/feedback', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'CF-Connecting-IP': '203.0.113.10',
    },
    body: JSON.stringify(body),
  });

  const env = {
    FEEDBACK_DB: db,
    IP_HASH_SALT: 'test-salt',
    TURNSTILE_DEV_BYPASS: 'true',
    ...envOverrides,
  } as Env;

  const context = {
    request,
    env,
    params: {},
    functionPath: '/api/feedback',
    waitUntil: (p: Promise<unknown>) => {
      waitUntilTasks.push(p);
    },
    passThroughOnException: () => {},
    next: async () => new Response(),
    data: {},
    plugins: {},
  } as unknown as PagesCtx;

  return { context, db: db as MockD1Database, waitUntilTasks };
}