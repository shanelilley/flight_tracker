import type { Aircraft, ProviderStatus, TrailPoint } from './types';

export interface AreaSubscription {
  lat: number;
  lon: number;
  radiusNm: number;
}

export type ClientMessage =
  | ({ type: 'subscribe' } & AreaSubscription)
  | { type: 'unsubscribe' }
  | { type: 'ping'; t: number };

export interface PollingStatus {
  /** Provider that served the latest update. */
  provider?: string;
  intervalMs: number;
  lastUpdateAt?: number;
  lastErrorAt?: number;
  lastError?: string;
  /** Number of consecutive failed polls across all providers. */
  failures: number;
}

export type ServerMessage =
  | { type: 'hello'; serverTime: number; version: string }
  | {
      type: 'snapshot';
      serverTime: number;
      area: AreaSubscription;
      aircraft: Aircraft[];
      trails: Record<string, TrailPoint[]>;
      polling: PollingStatus;
    }
  | {
      type: 'update';
      serverTime: number;
      aircraft: Aircraft[];
      removed: string[];
      /** New breadcrumb points recorded during this poll. */
      trailPoints: Record<string, TrailPoint>;
      /** Trails replaced wholesale (e.g. after a position jump), keyed by hex. */
      trailResets?: Record<string, TrailPoint[]>;
      polling: PollingStatus;
    }
  | { type: 'status'; serverTime: number; providers: ProviderStatus[]; polling: PollingStatus }
  | { type: 'pong'; t: number; serverTime: number }
  | { type: 'error'; message: string };
