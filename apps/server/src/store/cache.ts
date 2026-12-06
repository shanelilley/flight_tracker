import type { DatabaseSync } from 'node:sqlite';

/** Persistent namespaced TTL cache backed by SQLite, fronted by a small in-memory map. */
export class Cache {
  private readonly memory = new Map<string, { value: unknown; expiresAt: number }>();

  constructor(
    private readonly db: DatabaseSync,
    private readonly now: () => number = Date.now,
    private readonly memoryLimit = 2000,
  ) {}

  get<T>(ns: string, key: string): T | undefined {
    const id = `${ns}\u0000${key}`;
    const t = this.now();
    const hit = this.memory.get(id);
    if (hit) {
      if (hit.expiresAt > t) return hit.value as T;
      this.memory.delete(id);
    }
    const row = this.db
      .prepare('SELECT value, expires_at FROM cache WHERE ns = ? AND key = ?')
      .get(ns, key) as { value: string; expires_at: number } | undefined;
    if (!row || row.expires_at <= t) return undefined;
    const value = JSON.parse(row.value) as T;
    this.remember(id, value, row.expires_at);
    return value;
  }

  set(ns: string, key: string, value: unknown, ttlMs: number): void {
    const expiresAt = this.now() + ttlMs;
    this.db
      .prepare(
        `INSERT INTO cache (ns, key, value, expires_at) VALUES (?, ?, ?, ?)
         ON CONFLICT(ns, key) DO UPDATE SET value = excluded.value, expires_at = excluded.expires_at`,
      )
      .run(ns, key, JSON.stringify(value ?? null), expiresAt);
    this.remember(`${ns}\u0000${key}`, value, expiresAt);
  }

  async wrap<T>(
    ns: string,
    key: string,
    ttlMs: number | ((v: T) => number),
    fn: () => Promise<T>,
  ): Promise<T> {
    const cached = this.get<T>(ns, key);
    if (cached !== undefined) return cached;
    const value = await fn();
    this.set(ns, key, value, typeof ttlMs === 'function' ? ttlMs(value) : ttlMs);
    return value;
  }

  /** Deletes expired rows. Returns the number removed. */
  prune(): number {
    const t = this.now();
    for (const [k, v] of this.memory) if (v.expiresAt <= t) this.memory.delete(k);
    return Number(this.db.prepare('DELETE FROM cache WHERE expires_at <= ?').run(t).changes);
  }

  clear(ns?: string): void {
    if (ns) {
      this.db.prepare('DELETE FROM cache WHERE ns = ?').run(ns);
      for (const k of this.memory.keys()) if (k.startsWith(`${ns}\u0000`)) this.memory.delete(k);
    } else {
      this.db.prepare('DELETE FROM cache').run();
      this.memory.clear();
    }
  }

  private remember(id: string, value: unknown, expiresAt: number): void {
    if (this.memory.size >= this.memoryLimit) {
      const oldest = this.memory.keys().next().value;
      if (oldest !== undefined) this.memory.delete(oldest);
    }
    this.memory.set(id, { value, expiresAt });
  }
}
