import {
  boundsAround,
  distanceNm,
  mpsToFpm,
  mpsToKt,
  mToFt,
  nmToM,
  type Aircraft,
  type AreaSubscription,
  type PositionSource,
} from '@flight-tracker/shared';
import { HttpError, type HttpClient } from '../lib/http';
import type { LiveProvider } from './types';

const TOKEN_URL =
  'https://auth.opensky-network.org/auth/realms/opensky-network/protocol/openid-connect/token';
const STATES_URL = 'https://opensky-network.org/api/states/all';

/** OpenSky emitter category index → ADS-B category code. */
const CATEGORY: Record<number, string> = {
  2: 'A1',
  3: 'A2',
  4: 'A3',
  5: 'A4',
  6: 'A5',
  7: 'A6',
  8: 'A7',
  9: 'B1',
  10: 'B2',
  11: 'B3',
  12: 'B4',
  14: 'B6',
  15: 'B7',
  16: 'C1',
  17: 'C2',
  18: 'C3',
  19: 'C4',
  20: 'C5',
};

const POSITION_SOURCE: Record<number, PositionSource> = { 0: 'adsb', 1: 'other', 2: 'mlat', 3: 'other' };

export type OpenSkyState = [
  icao24: string,
  callsign: string | null,
  originCountry: string,
  timePosition: number | null,
  lastContact: number,
  lon: number | null,
  lat: number | null,
  baroAltM: number | null,
  onGround: boolean,
  velocityMps: number | null,
  trueTrack: number | null,
  verticalRateMps: number | null,
  sensors: number[] | null,
  geoAltM: number | null,
  squawk: string | null,
  spi: boolean,
  positionSource: number,
  category?: number,
];

export interface OpenSkyResponse {
  time: number;
  states: OpenSkyState[] | null;
}

export function normalizeOpenSky(s: OpenSkyState, provider = 'opensky'): Aircraft | null {
  const [
    hex,
    callsign,
    country,
    tPos,
    lastContact,
    lon,
    lat,
    baroAlt,
    onGround,
    vel,
    track,
    vrate,
    ,
    geoAlt,
    squawk,
  ] = s;
  if (lat === null || lon === null || !hex) return null;
  const cat = s[17];
  return {
    hex: hex.toLowerCase(),
    callsign: callsign?.trim() || undefined,
    originCountry: country || undefined,
    category: cat !== undefined ? CATEGORY[cat] : undefined,
    lat,
    lon,
    altBaroFt: !onGround && baroAlt !== null ? Math.round(mToFt(baroAlt)) : undefined,
    altGeomFt: geoAlt !== null ? Math.round(mToFt(geoAlt)) : undefined,
    onGround,
    gsKt: vel !== null ? mpsToKt(vel) : undefined,
    trackDeg: track ?? undefined,
    baroRateFpm: vrate !== null ? Math.round(mpsToFpm(vrate)) : undefined,
    squawk: squawk ?? undefined,
    source: POSITION_SOURCE[s[16]] ?? 'other',
    posTime: (tPos ?? lastContact) * 1000,
    flags: {},
    provider,
  };
}

/** Credits charged by OpenSky for a bounding-box query of the given area (square degrees). */
export function openSkyCost(areaSqDeg: number): number {
  if (areaSqDeg <= 25) return 1;
  if (areaSqDeg <= 100) return 2;
  if (areaSqDeg <= 400) return 3;
  return 4;
}

/**
 * OpenSky Network REST API. Works anonymously (≈400 credits/day, 10 s resolution); with an API
 * client (OAuth2 client credentials) it allows ≈4,000 credits/day and 5 s resolution.
 */
export class OpenSkyProvider implements LiveProvider {
  readonly info = {
    id: 'opensky',
    name: 'OpenSky Network',
    url: 'https://opensky-network.org',
    attribution: 'Live data: The OpenSky Network',
  };
  readonly maxRadiusNm = 250;
  readonly reserveFraction = 0;
  private token?: { value: string; expiresAt: number };

  constructor(
    private readonly http: HttpClient,
    private readonly credentials?: { clientId: string; clientSecret: string },
    private readonly now: () => number = Date.now,
  ) {}

  get minIntervalMs(): number {
    return this.credentials ? 5000 : 10_000;
  }

  dailyQuota(): number {
    return this.credentials ? 4000 : 400;
  }

  isConfigured(): boolean {
    return !!this.credentials;
  }

  cost(area: AreaSubscription): number {
    const b = boundsAround(area, nmToM(area.radiusNm));
    return openSkyCost((b.north - b.south) * (b.east - b.west));
  }

  private async authHeader(signal?: AbortSignal): Promise<Record<string, string>> {
    if (!this.credentials) return {};
    if (!this.token || this.token.expiresAt - 60_000 < this.now()) {
      const body = new URLSearchParams({
        grant_type: 'client_credentials',
        client_id: this.credentials.clientId,
        client_secret: this.credentials.clientSecret,
      }).toString();
      const res = await this.http.json<{ access_token: string; expires_in: number }>(TOKEN_URL, {
        method: 'POST',
        body,
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        signal,
        timeoutMs: 10_000,
      });
      if (!res.data?.access_token)
        throw new HttpError('OpenSky authentication returned no token', res.status);
      this.token = {
        value: res.data.access_token,
        expiresAt: this.now() + (res.data.expires_in ?? 1800) * 1000,
      };
    }
    return { Authorization: `Bearer ${this.token.value}` };
  }

  async fetchArea(area: AreaSubscription, signal?: AbortSignal): Promise<Aircraft[]> {
    const b = boundsAround(area, nmToM(area.radiusNm));
    const params = new URLSearchParams({
      lamin: b.south.toFixed(4),
      lomin: b.west.toFixed(4),
      lamax: b.north.toFixed(4),
      lomax: b.east.toFixed(4),
      extended: '1',
    });
    let headers = await this.authHeader(signal);
    let res;
    try {
      res = await this.http.json<OpenSkyResponse>(`${STATES_URL}?${params}`, {
        signal,
        headers,
        timeoutMs: 12_000,
      });
    } catch (err) {
      if (err instanceof HttpError && err.status === 401 && this.credentials) {
        this.token = undefined;
        headers = await this.authHeader(signal);
        res = await this.http.json<OpenSkyResponse>(`${STATES_URL}?${params}`, {
          signal,
          headers,
          timeoutMs: 12_000,
        });
      } else {
        throw err;
      }
    }
    const out: Aircraft[] = [];
    for (const s of res.data?.states ?? []) {
      const a = normalizeOpenSky(s, this.info.id);
      if (a && distanceNm(area, a) <= area.radiusNm) out.push(a);
    }
    return out;
  }
}
