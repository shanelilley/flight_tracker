import type { Aircraft, AreaSubscription, ProviderStatus, Settings } from '@flight-tracker/shared';
import { HttpError } from '../lib/http';
import { RateLimiter } from '../lib/limiter';
import type { QuotaLedger } from '../store/quota';
import type { LiveProvider } from './types';

/**
 * Metered sources are paced on the assumption that the app is open for at most this fraction of
 * the quota window, so a full day's budget is not burnt in the first hour.
 */
const ASSUMED_USAGE_FRACTION = 0.25;
const MAX_BACKOFF_MS = 5 * 60_000;

interface Runtime {
  provider: LiveProvider;
  limiter: RateLimiter;
  failures: number;
  openUntil: number;
  lastSuccessAt?: number;
  lastErrorAt?: number;
  lastError?: string;
  latencyMs?: number;
}

export interface FetchResult {
  aircraft: Aircraft[];
  provider: string;
  latencyMs: number;
}

export class AllProvidersFailedError extends Error {
  constructor(readonly errors: Array<{ provider: string; message: string }>) {
    super(
      errors.length
        ? `All live data sources failed: ${errors.map((e) => `${e.provider}: ${e.message}`).join('; ')}`
        : 'No live data source is available right now',
    );
    this.name = 'AllProvidersFailedError';
  }
}

/** Ordered failover across live providers with rate limiting, quotas and circuit breaking. */
export class ProviderManager {
  private readonly runtimes = new Map<string, Runtime>();

  constructor(
    providers: LiveProvider[],
    private readonly quota: QuotaLedger,
    private readonly settings: () => Settings,
    private readonly forced?: string[],
    private readonly now: () => number = Date.now,
  ) {
    for (const p of providers) {
      this.runtimes.set(p.info.id, {
        provider: p,
        limiter: new RateLimiter(p.minIntervalMs, now),
        failures: 0,
        openUntil: 0,
      });
    }
  }

  get(id: string): LiveProvider | undefined {
    return this.runtimes.get(id)?.provider;
  }

  /** Providers in the order they should be tried. */
  ordered(): Runtime[] {
    if (this.forced?.length) {
      return this.forced.map((id) => this.runtimes.get(id)).filter((r): r is Runtime => !!r);
    }
    const s = this.settings();
    const ids = [
      ...s.providerOrder,
      ...[...this.runtimes.keys()].filter((id) => !s.providerOrder.includes(id)),
    ];
    return ids
      .filter((id) => id !== 'mock' && !s.disabledProviders.includes(id))
      .map((id) => this.runtimes.get(id))
      .filter((r): r is Runtime => !!r);
  }

  /** Live-polling budget for a provider (excludes the share reserved for enrichment). */
  private liveBudget(p: LiveProvider): number | undefined {
    const q = p.dailyQuota();
    return q === undefined ? undefined : Math.floor(q * (1 - p.reserveFraction));
  }

  private hasLiveBudget(p: LiveProvider, area: AreaSubscription): boolean {
    const budget = this.liveBudget(p);
    if (budget === undefined) return true;
    return this.quota.state(p.info.id).used + p.cost(area) <= budget;
  }

  async fetchArea(area: AreaSubscription, signal?: AbortSignal): Promise<FetchResult> {
    const errors: Array<{ provider: string; message: string }> = [];
    const t = this.now();
    for (const rt of this.ordered()) {
      const p = rt.provider;
      if (rt.openUntil > t || !this.hasLiveBudget(p, area)) continue;
      const clamped = { ...area, radiusNm: Math.min(area.radiusNm, p.maxRadiusNm) };
      const started = this.now();
      try {
        const aircraft = await rt.limiter.schedule(() => {
          if (p.dailyQuota() !== undefined) this.quota.add(p.info.id, p.cost(clamped));
          return p.fetchArea(clamped, signal);
        });
        rt.failures = 0;
        rt.openUntil = 0;
        rt.lastSuccessAt = this.now();
        rt.latencyMs = this.now() - started;
        return { aircraft, provider: p.info.id, latencyMs: rt.latencyMs };
      } catch (err) {
        if (signal?.aborted) throw err;
        this.recordFailure(rt, err);
        errors.push({ provider: p.info.id, message: rt.lastError ?? 'error' });
      }
    }
    throw new AllProvidersFailedError(errors);
  }

  /**
   * Consumes quota for an enrichment request against a metered provider (e.g. adsb.lol traces).
   * Returns false if the full daily quota is used up.
   */
  tryConsume(id: string, n = 1): boolean {
    const rt = this.runtimes.get(id);
    if (!rt) return false;
    if (rt.openUntil > this.now()) return false;
    const q = rt.provider.dailyQuota();
    if (q === undefined) return true;
    if (this.quota.state(id).used + n > q) return false;
    this.quota.add(id, n);
    return true;
  }

  /** Reports an enrichment-request failure so 429s back off the shared quota. */
  reportError(id: string, err: unknown): void {
    const rt = this.runtimes.get(id);
    if (rt && err instanceof HttpError && err.status === 429) this.recordFailure(rt, err);
  }

  /** Minimum delay before polling `id` again, honouring rate limits and quota pacing. */
  minDelayMs(id: string, area: AreaSubscription): number {
    const rt = this.runtimes.get(id);
    if (!rt) return 0;
    const p = rt.provider;
    let delay = p.minIntervalMs;
    const budget = this.liveBudget(p);
    if (budget !== undefined) {
      const st = this.quota.state(id);
      const remaining = Math.max(1, (budget - st.used) / p.cost(area));
      const windowLeft = Math.max(0, st.resetsAt - this.now());
      delay = Math.max(delay, (windowLeft / remaining) * ASSUMED_USAGE_FRACTION);
    }
    return Math.round(delay);
  }

  private recordFailure(rt: Runtime, err: unknown): void {
    const t = this.now();
    rt.failures += 1;
    rt.lastErrorAt = t;
    rt.lastError = err instanceof Error ? err.message : String(err);
    const p = rt.provider;
    if (err instanceof HttpError && err.status === 429) {
      const waitMs = (err.retryAfterS ?? 60) * 1000;
      rt.openUntil = t + waitMs;
      const q = p.dailyQuota();
      if (q !== undefined && waitMs > 10 * 60_000) this.quota.exhaust(p.info.id, q, t + waitMs);
      return;
    }
    if (err instanceof HttpError && (err.status === 401 || err.status === 403)) {
      rt.openUntil = t + 10 * 60_000;
      return;
    }
    rt.openUntil = t + Math.min(MAX_BACKOFF_MS, 2000 * 2 ** Math.min(8, rt.failures - 1));
  }

  status(): ProviderStatus[] {
    const s = this.settings();
    const t = this.now();
    const active = new Set(this.ordered().map((r) => r.provider.info.id));
    const list = this.forced?.length ? this.ordered() : [...this.runtimes.values()];
    return list
      .filter((rt) => rt.provider.info.id !== 'mock' || this.forced?.includes('mock'))
      .map((rt) => {
        const p = rt.provider;
        const q = p.dailyQuota();
        const quota = q !== undefined ? this.quota.state(p.info.id) : undefined;
        const enabled = active.has(p.info.id);
        let state: ProviderStatus['state'] = 'idle';
        if (!enabled) state = 'disabled';
        else if (rt.openUntil > t) state = 'down';
        else if (rt.failures > 0) state = 'degraded';
        else if (rt.lastSuccessAt) state = 'ok';
        return {
          id: p.info.id,
          name: p.info.name,
          url: p.info.url,
          state,
          configured: p.isConfigured(),
          enabled: enabled && !s.disabledProviders.includes(p.info.id),
          lastSuccessAt: rt.lastSuccessAt,
          lastErrorAt: rt.lastErrorAt,
          lastError: rt.lastError,
          quotaUsed: quota?.used,
          quotaLimit: q,
          quotaResetsAt: quota?.resetsAt,
          latencyMs: rt.latencyMs,
        };
      });
  }
}
