export type D1MockHandlers = {
  onPrepare?: (sql: string, binds: unknown[]) => void;
  countByIp?: number;
  hasDuplicate?: boolean;
  dailyCount?: number;
  insertShouldFail?: boolean;
};

export type MockD1Database = D1Database & {
  calls: { sql: string; binds: unknown[] }[];
};

export function createMockD1(handlers: D1MockHandlers = {}): MockD1Database {
  const calls: { sql: string; binds: unknown[] }[] = [];

  const db = {
    calls,
    prepare(sql: string) {
      return {
        bind(...binds: unknown[]) {
          handlers.onPrepare?.(sql, binds);
          calls.push({ sql, binds });
          return {
            async first<T>() {
              if (/COUNT\(\*\)/i.test(sql) && /ip_hash/i.test(sql)) {
                return { c: handlers.countByIp ?? 0 } as T;
              }
              if (/COUNT\(\*\)/i.test(sql) && !/ip_hash/i.test(sql)) {
                return { c: handlers.dailyCount ?? 0 } as T;
              }
              if (/SELECT 1 FROM feedback_submissions WHERE ip_hash/i.test(sql)) {
                return handlers.hasDuplicate ? ({ 1: 1 } as T) : null;
              }
              return null;
            },
            async run() {
              if (/INSERT INTO feedback_submissions/i.test(sql)) {
                if (handlers.insertShouldFail) throw new Error('insert_fail');
                return { meta: { changes: 1 } };
              }
              return { meta: { changes: 1 } };
            },
            async all<T>() {
              return { results: [] as T[] };
            },
          };
        },
      };
    },
  };

  return db as unknown as MockD1Database;
}