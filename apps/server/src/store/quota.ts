import type { DatabaseSync } from 'node:sqlite';

export const QUOTA_WINDOW_MS = 24 * 60 * 60 * 1000;

export interface QuotaState {
  used: number;
  windowStart: number;
  resetsAt: number;
}

/** Persistent per-provider request counter over a rolling 24 h window. */
export class QuotaLedger {
  constructor(
    private readonly db: DatabaseSync,
    private readonly now: () => number = Date.now,
  ) {}

  state(provider: string): QuotaState {
    const t = this.now();
    const row = this.db.prepare('SELECT window_start, used FROM quota WHERE provider = ?').get(provider) as
      | { window_start: number; used: number }
      | undefined;
    if (!row || t - row.window_start >= QUOTA_WINDOW_MS) {
      return { used: 0, windowStart: t, resetsAt: t + QUOTA_WINDOW_MS };
    }
    return { used: row.used, windowStart: row.window_start, resetsAt: row.window_start + QUOTA_WINDOW_MS };
  }

  add(provider: string, n = 1): QuotaState {
    const s = this.state(provider);
    const next = { ...s, used: s.used + n };
    this.db
      .prepare(
        `INSERT INTO quota (provider, window_start, used) VALUES (?, ?, ?)
         ON CONFLICT(provider) DO UPDATE SET window_start = excluded.window_start, used = excluded.used`,
      )
      .run(provider, next.windowStart, next.used);
    return next;
  }

  /** Marks the quota as exhausted until `untilMs` (used after a 429). */
  exhaust(provider: string, limit: number, untilMs: number): void {
    const windowStart = untilMs - QUOTA_WINDOW_MS;
    this.db
      .prepare(
        `INSERT INTO quota (provider, window_start, used) VALUES (?, ?, ?)
         ON CONFLICT(provider) DO UPDATE SET window_start = excluded.window_start, used = excluded.used`,
      )
      .run(provider, windowStart, limit);
  }
}
