import type { Aircraft, AreaSubscription } from '@flight-tracker/shared';
import type { HttpClient } from '../lib/http';
import { normalizeReadsbResponse, type ReadsbResponse } from './readsb';
import type { LiveProvider } from './types';

const coord = (v: number): string => v.toFixed(4);
const radius = (nm: number, max: number): string => String(Math.max(1, Math.min(max, Math.ceil(nm))));

/** adsb.fi open data API — free for personal, non-commercial use, max 1 request/second. */
export class AdsbFiProvider implements LiveProvider {
  readonly info = {
    id: 'adsbfi',
    name: 'adsb.fi',
    url: 'https://adsb.fi',
    attribution: 'Live data: adsb.fi',
  };
  readonly minIntervalMs = 1100;
  readonly maxRadiusNm = 250;
  readonly reserveFraction = 0;

  constructor(
    private readonly http: HttpClient,
    private readonly now: () => number = Date.now,
  ) {}

  dailyQuota(): number | undefined {
    return undefined;
  }

  cost(): number {
    return 1;
  }

  isConfigured(): boolean {
    return true;
  }

  async fetchArea(area: AreaSubscription, signal?: AbortSignal): Promise<Aircraft[]> {
    const url = `https://opendata.adsb.fi/api/v3/lat/${coord(area.lat)}/lon/${coord(area.lon)}/dist/${radius(area.radiusNm, this.maxRadiusNm)}`;
    const res = await this.http.json<ReadsbResponse>(url, { signal, timeoutMs: 8000 });
    return normalizeReadsbResponse(res.data, this.info.id, this.now());
  }
}

/** adsb.lol API — ODbL licensed; 500 requests/day per IP without a key, more with a free key. */
export class AdsbLolProvider implements LiveProvider {
  readonly info = {
    id: 'adsblol',
    name: 'adsb.lol',
    url: 'https://adsb.lol',
    attribution: 'Live data: adsb.lol (ODbL)',
  };
  readonly minIntervalMs = 2000;
  readonly maxRadiusNm = 250;
  /** Keep 40 % of the daily budget for aircraft history (trace) lookups. */
  readonly reserveFraction = 0.4;

  constructor(
    private readonly http: HttpClient,
    private readonly apiKey?: string,
    private readonly quotaOverride?: number,
    private readonly now: () => number = Date.now,
  ) {}

  dailyQuota(): number {
    return this.quotaOverride ?? (this.apiKey ? 1000 : 500);
  }

  cost(): number {
    return 1;
  }

  isConfigured(): boolean {
    return !!this.apiKey;
  }

  headers(): Record<string, string> {
    return this.apiKey ? { 'x-api-key': this.apiKey } : {};
  }

  async fetchArea(area: AreaSubscription, signal?: AbortSignal): Promise<Aircraft[]> {
    const url = `https://api.adsb.lol/v2/lat/${coord(area.lat)}/lon/${coord(area.lon)}/dist/${radius(area.radiusNm, this.maxRadiusNm)}`;
    const res = await this.http.json<ReadsbResponse>(url, {
      signal,
      timeoutMs: 8000,
      headers: this.headers(),
    });
    return normalizeReadsbResponse(res.data, this.info.id, this.now());
  }
}
