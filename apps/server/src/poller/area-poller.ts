import {
  distanceM,
  KT_TO_MPS,
  type Aircraft,
  type AreaSubscription,
  type PollingStatus,
  type ServerMessage,
  type Settings,
  type TrailPoint,
} from '@flight-tracker/shared';
import { AllProvidersFailedError, type ProviderManager } from '../providers/manager';

export interface Subscriber {
  send(msg: ServerMessage): void;
}

export interface Logger {
  info(obj: unknown, msg?: string): void;
  warn(obj: unknown, msg?: string): void;
  debug(obj: unknown, msg?: string): void;
}

export interface PollerDeps {
  manager: ProviderManager;
  settings: () => Settings;
  log: Logger;
  now?: () => number;
  /** How long to keep polling after the last subscriber leaves. */
  idleGraceMs?: number;
  onIdle?: (poller: AreaPoller) => void;
}

/** Breadcrumbs are kept server-side for up to an hour so new tabs see recent history. */
const TRAIL_RETENTION_MS = 60 * 60_000;
const MAX_TRAIL_POINTS = 720;
/** Faster than this between two reports means a bad position or a recycled address. */
const MAX_PLAUSIBLE_KT = 1500;

const STATIC_FIELDS = [
  'registration',
  'typeCode',
  'typeDesc',
  'operator',
  'year',
  'category',
  'originCountry',
] as const;

function mergeAircraft(prev: Aircraft | undefined, next: Aircraft): Aircraft {
  if (!prev) return next;
  const merged = { ...next };
  for (const f of STATIC_FIELDS) {
    if (merged[f] === undefined && prev[f] !== undefined) (merged as Record<string, unknown>)[f] = prev[f];
  }
  if (!merged.callsign && prev.callsign) merged.callsign = prev.callsign;
  return merged;
}

export const areaKey = (a: AreaSubscription): string =>
  `${a.lat.toFixed(3)},${a.lon.toFixed(3)},${a.radiusNm}`;

export class AreaPoller {
  readonly key: string;
  private readonly aircraft = new Map<string, Aircraft>();
  private readonly trails = new Map<string, TrailPoint[]>();
  private readonly subscribers = new Set<Subscriber>();
  private readonly now: () => number;
  private timer?: NodeJS.Timeout;
  private idleTimer?: NodeJS.Timeout;
  private abort?: AbortController;
  private ticking = false;
  private stopped = false;
  private hasData = false;
  private lastTickAt = 0;
  private status: PollingStatus;

  constructor(
    readonly area: AreaSubscription,
    private readonly deps: PollerDeps,
  ) {
    this.key = areaKey(area);
    this.now = deps.now ?? Date.now;
    this.status = { intervalMs: deps.settings().refreshIntervalS * 1000, failures: 0 };
  }

  get subscriberCount(): number {
    return this.subscribers.size;
  }

  add(sub: Subscriber): void {
    this.subscribers.add(sub);
    if (this.idleTimer) {
      clearTimeout(this.idleTimer);
      this.idleTimer = undefined;
    }
    if (this.hasData) sub.send(this.snapshot());
    if (!this.timer && !this.ticking && !this.stopped) void this.tick();
  }

  remove(sub: Subscriber): void {
    this.subscribers.delete(sub);
    if (this.subscribers.size === 0 && !this.idleTimer) {
      this.idleTimer = setTimeout(() => {
        this.idleTimer = undefined;
        if (this.subscribers.size === 0) {
          this.stop();
          this.deps.onIdle?.(this);
        }
      }, this.deps.idleGraceMs ?? 120_000);
      this.idleTimer.unref?.();
    }
  }

  stop(): void {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.timer = undefined;
    this.idleTimer = undefined;
    this.abort?.abort();
  }

  /** Re-evaluates the wait before the next poll (e.g. after the refresh interval changes). */
  reschedule(): void {
    if (this.stopped || this.ticking || !this.timer) return;
    clearTimeout(this.timer);
    this.timer = undefined;
    this.scheduleNext();
  }

  snapshot(): ServerMessage {
    const trails: Record<string, TrailPoint[]> = {};
    for (const [hex, t] of this.trails) if (this.aircraft.has(hex)) trails[hex] = t;
    return {
      type: 'snapshot',
      serverTime: this.now(),
      area: this.area,
      aircraft: [...this.aircraft.values()],
      trails,
      polling: { ...this.status },
    };
  }

  private broadcast(msg: ServerMessage): void {
    for (const s of this.subscribers) {
      try {
        s.send(msg);
      } catch (err) {
        this.deps.log.debug({ err }, 'failed to send to subscriber');
      }
    }
  }

  private nextDelayMs(): number {
    const s = this.deps.settings();
    let delay = s.refreshIntervalS * 1000;
    if (this.status.provider)
      delay = Math.max(delay, this.deps.manager.minDelayMs(this.status.provider, this.area));
    if (this.status.failures > 0)
      delay = Math.max(delay, Math.min(60_000, 2000 * 2 ** (this.status.failures - 1)));
    return delay;
  }

  private scheduleNext(): void {
    if (this.stopped) return;
    const delay = this.nextDelayMs();
    this.status.intervalMs = delay;
    const wait = Math.max(250, this.lastTickAt + delay - this.now());
    this.timer = setTimeout(() => {
      this.timer = undefined;
      void this.tick();
    }, wait);
    this.timer.unref?.();
  }

  async tick(): Promise<void> {
    if (this.ticking || this.stopped) return;
    this.ticking = true;
    this.lastTickAt = this.now();
    this.abort = new AbortController();
    try {
      const res = await this.deps.manager.fetchArea(this.area, this.abort.signal);
      const t = this.now();
      const providerChanged = this.status.provider !== res.provider;
      this.status = {
        ...this.status,
        provider: res.provider,
        lastUpdateAt: t,
        failures: 0,
        lastError: undefined,
      };
      const update = this.ingest(res.aircraft, t);
      const first = !this.hasData;
      this.hasData = true;
      if (first) this.broadcast(this.snapshot());
      else this.broadcast({ type: 'update', serverTime: t, ...update, polling: { ...this.status } });
      if (providerChanged || first) {
        this.broadcast({
          type: 'status',
          serverTime: t,
          providers: this.deps.manager.status(),
          polling: { ...this.status },
        });
      }
    } catch (err) {
      if (this.stopped) return;
      const t = this.now();
      const message = err instanceof Error ? err.message : String(err);
      this.status = {
        ...this.status,
        failures: this.status.failures + 1,
        lastErrorAt: t,
        lastError: message,
      };
      if (!(err instanceof AllProvidersFailedError)) this.deps.log.warn({ err }, 'poll failed');
      else this.deps.log.debug({ message }, 'poll failed');
      const removed = this.expire(t);
      if (this.hasData) {
        this.broadcast({
          type: 'update',
          serverTime: t,
          aircraft: [],
          removed,
          trailPoints: {},
          polling: { ...this.status },
        });
      }
      this.broadcast({
        type: 'status',
        serverTime: t,
        providers: this.deps.manager.status(),
        polling: { ...this.status },
      });
    } finally {
      this.ticking = false;
      this.abort = undefined;
      this.scheduleNext();
    }
  }

  /** Merges a provider response, records breadcrumbs and expires stale aircraft. */
  ingest(
    list: Aircraft[],
    t: number,
  ): {
    aircraft: Aircraft[];
    removed: string[];
    trailPoints: Record<string, TrailPoint>;
    trailResets?: Record<string, TrailPoint[]>;
  } {
    const changed: Aircraft[] = [];
    const trailPoints: Record<string, TrailPoint> = {};
    const trailResets: Record<string, TrailPoint[]> = {};
    for (const a of list) {
      const prev = this.aircraft.get(a.hex);
      if (prev && a.posTime < prev.posTime) continue;
      const merged = mergeAircraft(prev, a);
      this.aircraft.set(a.hex, merged);
      if (prev && prev.posTime === merged.posTime && prev.lat === merged.lat && prev.lon === merged.lon)
        continue;
      changed.push(merged);

      const alt = merged.onGround ? 0 : (merged.altBaroFt ?? merged.altGeomFt ?? null);
      const pt: TrailPoint = [merged.lon, merged.lat, alt, merged.posTime];
      let trail = this.trails.get(a.hex);
      if (!trail) {
        trail = [];
        this.trails.set(a.hex, trail);
      }
      const last = trail.at(-1);
      if (!last) {
        trail.push(pt);
        trailPoints[a.hex] = pt;
        continue;
      }
      const dt = pt[3] - last[3];
      if (dt <= 0) continue;
      const d = distanceM({ lon: last[0], lat: last[1] }, { lon: pt[0], lat: pt[1] });
      const kt = d / (dt / 1000) / KT_TO_MPS;
      if (kt > MAX_PLAUSIBLE_KT && d > 2000) {
        trail.length = 0;
        trail.push(pt);
        trailResets[a.hex] = [pt];
        continue;
      }
      const altChanged = last[2] !== null && pt[2] !== null && Math.abs(last[2] - pt[2]) >= 100;
      if (d >= 30 || dt >= 15_000 || altChanged) {
        trail.push(pt);
        trailPoints[a.hex] = pt;
        const cutoff = t - TRAIL_RETENTION_MS;
        let drop = 0;
        while (drop < trail.length - 1 && trail[drop]![3] < cutoff) drop++;
        if (trail.length - drop > MAX_TRAIL_POINTS) drop = trail.length - MAX_TRAIL_POINTS;
        if (drop > 0) trail.splice(0, drop);
      }
    }
    const removed = this.expire(t);
    return {
      aircraft: changed,
      removed,
      trailPoints,
      trailResets: Object.keys(trailResets).length ? trailResets : undefined,
    };
  }

  private expire(t: number): string[] {
    const staleMs = this.deps.settings().staleTimeoutS * 1000;
    const removed: string[] = [];
    for (const [hex, a] of this.aircraft) {
      if (t - a.posTime > staleMs) {
        this.aircraft.delete(hex);
        this.trails.delete(hex);
        removed.push(hex);
      }
    }
    return removed;
  }
}

/** Routes client subscriptions to shared per-area pollers. */
export class PollingHub {
  private readonly pollers = new Map<string, AreaPoller>();
  private readonly subs = new Map<Subscriber, AreaPoller>();

  constructor(private readonly deps: Omit<PollerDeps, 'onIdle'>) {}

  subscribe(sub: Subscriber, area: AreaSubscription): AreaPoller {
    const key = areaKey(area);
    const current = this.subs.get(sub);
    if (current?.key === key) {
      sub.send(current.snapshot());
      return current;
    }
    this.unsubscribe(sub);
    let poller = this.pollers.get(key);
    if (!poller) {
      poller = new AreaPoller(area, { ...this.deps, onIdle: (p) => this.pollers.delete(p.key) });
      this.pollers.set(key, poller);
      this.deps.log.info({ area }, 'started polling area');
    }
    this.subs.set(sub, poller);
    poller.add(sub);
    return poller;
  }

  unsubscribe(sub: Subscriber): void {
    const poller = this.subs.get(sub);
    if (!poller) return;
    this.subs.delete(sub);
    poller.remove(sub);
  }

  reschedule(): void {
    for (const p of this.pollers.values()) p.reschedule();
  }

  get activeAreas(): AreaSubscription[] {
    return [...this.pollers.values()].filter((p) => p.subscriberCount > 0).map((p) => p.area);
  }

  close(): void {
    for (const p of this.pollers.values()) p.stop();
    this.pollers.clear();
    this.subs.clear();
  }
}
