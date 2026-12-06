import { angleDiff, distanceM, type AircraftTrace, type TracePoint } from '@flight-tracker/shared';
import { HttpError, type HttpClient } from '../lib/http';
import { InFlight } from '../lib/limiter';
import type { ProviderManager } from '../providers/manager';
import type { MockProvider } from '../providers/mock';
import type { Cache } from '../store/cache';

const TRACE_TTL_MS = 2 * 60_000;
/** A gap this long between reports starts a new leg even when the source does not flag one. */
const LEG_GAP_MS = 30 * 60_000;
const MAX_POINTS = 5000;

type RawTracePoint = [
  number,
  number,
  number,
  number | 'ground' | null,
  number | null,
  number | null,
  number,
  number | null,
  ...unknown[],
];

interface RawTrace {
  icao?: string;
  timestamp?: number;
  trace?: RawTracePoint[];
}

export class TraceUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TraceUnavailableError';
  }
}

const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);

/** Drops points that add nothing visually (straight, level, close together), keeping leg starts. */
function keepPoint(prev: TracePoint | undefined, p: TracePoint): boolean {
  if (!prev || p.newLeg) return true;
  if (p.t - prev.t >= 60_000) return true;
  if (prev.altFt !== null && p.altFt !== null && Math.abs(prev.altFt - p.altFt) >= 200) return true;
  if (
    prev.trackDeg !== undefined &&
    p.trackDeg !== undefined &&
    Math.abs(angleDiff(prev.trackDeg, p.trackDeg)) >= 4
  )
    return true;
  return distanceM(prev, p) >= 1500;
}

export function parseReadsbTrace(
  body: RawTrace | null,
  hex: string,
  now: number,
  source = 'adsblol',
): AircraftTrace {
  const base = (body?.timestamp ?? 0) * 1000;
  const points: TracePoint[] = [];
  let prevT: number | undefined;
  let pending: TracePoint | undefined;
  const raw = body?.trace ?? [];
  for (let i = 0; i < raw.length; i++) {
    const p = raw[i];
    if (!Array.isArray(p)) continue;
    const lat = num(p[1]);
    const lon = num(p[2]);
    const dt = num(p[0]);
    if (lat === undefined || lon === undefined || dt === undefined) continue;
    const t = Math.round(base + dt * 1000);
    const flags = num(p[6]) ?? 0;
    const newLeg = (flags & 2) !== 0 || (prevT !== undefined && t - prevT > LEG_GAP_MS);
    const point: TracePoint = {
      t,
      lat,
      lon,
      altFt: p[3] === 'ground' ? 0 : (num(p[3]) ?? null),
      gsKt: num(p[4]),
      trackDeg: num(p[5]),
      vrateFpm: num(p[7]),
      newLeg: newLeg && points.length > 0 ? true : undefined,
    };
    prevT = t;
    if (point.newLeg && pending) points.push(pending);
    if (keepPoint(points.at(-1), point)) {
      points.push(point);
      pending = undefined;
    } else pending = point;
  }
  if (pending) points.push(pending);
  const trimmed = points.length > MAX_POINTS ? points.slice(-MAX_POINTS) : points;
  return { hex, points: trimmed, source, fetchedAt: now };
}

export interface TraceServiceOptions {
  http: HttpClient;
  cache: Cache;
  manager: ProviderManager;
  adsblolHeaders: () => Record<string, string>;
  mock?: MockProvider;
  now?: () => number;
}

/** Full-day flight history for one aircraft, served from adsb.lol's trace files. */
export class TraceService {
  private readonly inflight = new InFlight<AircraftTrace>();
  private readonly now: () => number;

  constructor(private readonly opts: TraceServiceOptions) {
    this.now = opts.now ?? Date.now;
  }

  get(hex: string): Promise<AircraftTrace> {
    const id = hex.toLowerCase();
    if (this.opts.mock) {
      return Promise.resolve({
        hex: id,
        points: this.opts.mock.trace(id, 25),
        source: 'mock',
        fetchedAt: this.now(),
      });
    }
    if (!/^[0-9a-f]{6}$/.test(id))
      return Promise.reject(new TraceUnavailableError('History is only available for ICAO addresses'));
    return this.inflight.run(id, () =>
      this.opts.cache.wrap('trace', id, TRACE_TTL_MS, async () => {
        if (!this.opts.manager.tryConsume('adsblol')) {
          throw new TraceUnavailableError(
            'Flight history quota is used up for today — showing the locally recorded trail instead',
          );
        }
        try {
          const res = await this.opts.http.json<RawTrace>(`https://api.adsb.lol/1/trace/full/${id}`, {
            headers: this.opts.adsblolHeaders(),
            allowStatus: [404],
            timeoutMs: 10_000,
          });
          return parseReadsbTrace(res.status === 404 ? null : res.data, id, this.now());
        } catch (err) {
          this.opts.manager.reportError('adsblol', err);
          if (err instanceof HttpError && err.status === 429) {
            throw new TraceUnavailableError('Flight history is rate limited right now — try again shortly');
          }
          throw err;
        }
      }),
    );
  }
}
