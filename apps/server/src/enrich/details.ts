import {
  alongTrackDistanceM,
  countryFromHex,
  crossTrackDistanceM,
  distanceM,
  nmToM,
  type AircraftDetails,
  type FlightRoute,
  type LatLon,
  type RouteAirport,
} from '@flight-tracker/shared';
import type { HttpClient } from '../lib/http';
import { InFlight, RateLimiter } from '../lib/limiter';
import type { MockProvider } from '../providers/mock';
import type { Cache } from '../store/cache';

const HOUR_MS = 60 * 60 * 1000;
const AIRCRAFT_TTL_MS = 7 * 24 * HOUR_MS;
const NEGATIVE_TTL_MS = 12 * HOUR_MS;

interface AdsbdbAirport {
  country_iso_name?: string;
  country_name?: string;
  elevation?: number;
  iata_code?: string;
  icao_code?: string;
  latitude: number;
  longitude: number;
  municipality?: string;
  name?: string;
}

interface AdsbdbCallsignResponse {
  response?: {
    flightroute?: {
      callsign: string;
      callsign_icao?: string;
      callsign_iata?: string;
      airline?: {
        name?: string;
        icao?: string;
        iata?: string;
        country?: string;
        country_iso?: string;
        callsign?: string;
      } | null;
      origin?: AdsbdbAirport;
      destination?: AdsbdbAirport;
    };
  };
}

interface AdsbdbAircraftResponse {
  response?: {
    aircraft?: {
      type?: string;
      icao_type?: string;
      manufacturer?: string;
      mode_s?: string;
      registration?: string;
      registered_owner_country_iso_name?: string;
      registered_owner_country_name?: string;
      registered_owner_operator_flag_code?: string | null;
      registered_owner?: string;
      url_photo?: string | null;
      url_photo_thumbnail?: string | null;
    };
  };
}

interface HexdbAircraft {
  ModeS?: string;
  Registration?: string;
  Manufacturer?: string;
  ICAOTypeCode?: string;
  Type?: string;
  RegisteredOwners?: string;
  OperatorFlagCode?: string;
}

interface RoutesetAirport {
  icao?: string;
  iata?: string;
  name?: string;
  location?: string;
  countryiso2?: string;
  lat: number;
  lon: number;
  alt_feet?: number;
}

interface RoutesetEntry {
  callsign?: string;
  airport_codes?: string;
  plausible?: boolean | number;
  _airports?: RoutesetAirport[];
}

/** Registry facts about an airframe — independent of the flight it is operating. */
export type AircraftInfo = Pick<
  AircraftDetails,
  | 'registration'
  | 'typeCode'
  | 'type'
  | 'manufacturer'
  | 'owner'
  | 'ownerCountry'
  | 'ownerCountryIso'
  | 'operatorFlagCode'
  | 'photoUrl'
  | 'photoThumbUrl'
  | 'photoCredit'
  | 'photoLink'
> & { source: string };

const clean = (v: string | null | undefined): string | undefined => {
  const s = v?.trim();
  return s && s.toLowerCase() !== 'unknown' ? s : undefined;
};

export function parseAdsbdbAircraft(body: AdsbdbAircraftResponse | null): AircraftInfo | null {
  const a = body?.response?.aircraft;
  if (!a || typeof a !== 'object') return null;
  const registration = clean(a.registration);
  return {
    registration,
    typeCode: clean(a.icao_type),
    type: clean(a.type),
    manufacturer: clean(a.manufacturer),
    owner: clean(a.registered_owner),
    ownerCountry: clean(a.registered_owner_country_name),
    ownerCountryIso: clean(a.registered_owner_country_iso_name),
    operatorFlagCode: clean(a.registered_owner_operator_flag_code),
    photoUrl: clean(a.url_photo),
    photoThumbUrl: clean(a.url_photo_thumbnail),
    photoCredit: a.url_photo ? 'airport-data.com' : undefined,
    photoLink:
      a.url_photo && registration
        ? `https://www.airport-data.com/aircraft/${encodeURIComponent(registration)}.html`
        : undefined,
    source: 'adsbdb',
  };
}

export function parseHexdbAircraft(body: HexdbAircraft | null): AircraftInfo | null {
  if (!body || typeof body !== 'object' || !(body.Registration || body.ICAOTypeCode || body.Type))
    return null;
  return {
    registration: clean(body.Registration),
    typeCode: clean(body.ICAOTypeCode),
    type: clean(body.Type),
    manufacturer: clean(body.Manufacturer),
    owner: clean(body.RegisteredOwners),
    operatorFlagCode: clean(body.OperatorFlagCode),
    source: 'hexdb',
  };
}

const fromAdsbdbAirport = (a: AdsbdbAirport | undefined): RouteAirport | undefined =>
  a && Number.isFinite(a.latitude) && Number.isFinite(a.longitude)
    ? {
        icao: clean(a.icao_code),
        iata: clean(a.iata_code),
        name: clean(a.name),
        municipality: clean(a.municipality),
        countryIso: clean(a.country_iso_name),
        countryName: clean(a.country_name),
        lat: a.latitude,
        lon: a.longitude,
        elevationFt: a.elevation,
      }
    : undefined;

export function parseAdsbdbCallsign(body: AdsbdbCallsignResponse | null): FlightRoute | null {
  const r = body?.response?.flightroute;
  if (!r || typeof r !== 'object') return null;
  const origin = fromAdsbdbAirport(r.origin);
  const destination = fromAdsbdbAirport(r.destination);
  if (!origin && !destination) return null;
  const al = r.airline;
  return {
    callsign: r.callsign_icao ?? r.callsign,
    callsignIata: clean(r.callsign_iata),
    airline: al
      ? {
          name: clean(al.name),
          icao: clean(al.icao),
          iata: clean(al.iata),
          country: clean(al.country),
          countryIso: clean(al.country_iso),
          callsign: clean(al.callsign),
        }
      : undefined,
    origin,
    destination,
    source: 'adsbdb',
  };
}

const fromRoutesetAirport = (a: RoutesetAirport): RouteAirport => ({
  icao: clean(a.icao),
  iata: clean(a.iata),
  name: clean(a.name),
  municipality: clean(a.location),
  countryIso: clean(a.countryiso2),
  lat: a.lat,
  lon: a.lon,
  elevationFt: a.alt_feet,
});

/** Distance from a point to the great-circle segment a→b (not the infinite great circle). */
function segmentDistanceM(a: LatLon, b: LatLon, p: LatLon): number {
  const along = alongTrackDistanceM(a, b, p);
  if (along < 0) return distanceM(a, p);
  if (along > distanceM(a, b)) return distanceM(b, p);
  return Math.abs(crossTrackDistanceM(a, b, p));
}

/** Picks the leg of a (possibly multi-stop) route that the aircraft is most likely flying. */
export function parseRouteset(body: unknown, callsign: string, pos?: LatLon): FlightRoute | null {
  if (!Array.isArray(body)) return null;
  const entry = (body as RoutesetEntry[]).find(
    (e) => e?.callsign?.trim().toUpperCase() === callsign.toUpperCase(),
  );
  const airports = entry?._airports?.filter((a) => Number.isFinite(a?.lat) && Number.isFinite(a?.lon)) ?? [];
  if (airports.length < 2) return null;
  let best = 0;
  if (pos && airports.length > 2) {
    let bestScore = Infinity;
    for (let i = 0; i < airports.length - 1; i++) {
      const score = segmentDistanceM(airports[i]!, airports[i + 1]!, pos);
      if (score < bestScore) {
        bestScore = score;
        best = i;
      }
    }
  }
  return {
    callsign: callsign.toUpperCase(),
    origin: fromRoutesetAirport(airports[best]!),
    destination: fromRoutesetAirport(airports[best + 1]!),
    source: 'adsb.lol',
  };
}

/** Whether a position is consistent with flying between the route's origin and destination. */
export function routeConfidence(route: FlightRoute, pos?: LatLon): NonNullable<FlightRoute['confidence']> {
  const { origin: o, destination: d } = route;
  if (!pos || !o || !d) return 'unknown';
  const length = distanceM(o, d);
  if (length < 1000) return 'unknown';
  const tolerance = Math.max(nmToM(50), length * 0.1);
  const xt = Math.abs(crossTrackDistanceM(o, d, pos));
  const along = alongTrackDistanceM(o, d, pos);
  return xt <= tolerance && along >= -tolerance && along <= length + tolerance ? 'plausible' : 'suspect';
}

export interface DetailsQuery {
  callsign?: string;
  lat?: number;
  lon?: number;
}

export interface DetailsServiceOptions {
  http: HttpClient;
  cache: Cache;
  routeTtlMs: () => number;
  mock?: MockProvider;
  now?: () => number;
}

/** Aircraft registry, photo and route lookups with caching and graceful fallbacks. */
export class DetailsService {
  private readonly limiter = new RateLimiter(150);
  private readonly inflight = new InFlight<AircraftDetails>();
  private readonly now: () => number;

  constructor(private readonly opts: DetailsServiceOptions) {
    this.now = opts.now ?? Date.now;
  }

  get(hex: string, q: DetailsQuery = {}): Promise<AircraftDetails> {
    const callsign = q.callsign?.trim().toUpperCase() || undefined;
    return this.inflight.run(`${hex}|${callsign ?? ''}`, () => this.load(hex.toLowerCase(), callsign, q));
  }

  private async load(hex: string, callsign: string | undefined, q: DetailsQuery): Promise<AircraftDetails> {
    const pos = q.lat !== undefined && q.lon !== undefined ? { lat: q.lat, lon: q.lon } : undefined;
    const hexCountry = countryFromHex(hex);
    if (this.opts.mock) {
      const d = this.opts.mock.details(hex);
      if (d) return { ...d, hexCountry: hexCountry?.country, hexCountryIso: hexCountry?.iso };
    }
    const [info, route] = await Promise.all([
      this.aircraftInfo(hex).catch(() => null),
      callsign ? this.route(callsign, pos).catch(() => null) : Promise.resolve(null),
    ]);
    const sources = new Set<string>();
    if (info) sources.add(info.source);
    if (route) sources.add(route.source);
    const { source: _ignored, ...infoFields } = info ?? { source: '' };
    return {
      hex,
      ...infoFields,
      route: route ? { ...route, confidence: routeConfidence(route, pos) } : undefined,
      hexCountry: hexCountry?.country,
      hexCountryIso: hexCountry?.iso,
      sources: [...sources],
      fetchedAt: this.now(),
    };
  }

  private aircraftInfo(hex: string): Promise<AircraftInfo | null> {
    if (hex.startsWith('~')) return Promise.resolve(null);
    return this.opts.cache.wrap(
      'aircraft',
      hex,
      (v: AircraftInfo | null) => (v ? AIRCRAFT_TTL_MS : NEGATIVE_TTL_MS),
      async () => {
        const res = await this.limiter.schedule(() =>
          this.opts.http.json<AdsbdbAircraftResponse>(`https://api.adsbdb.com/v0/aircraft/${hex}`, {
            allowStatus: [404],
            timeoutMs: 6000,
          }),
        );
        const fromAdsbdb = parseAdsbdbAircraft(res.data);
        if (fromAdsbdb) return fromAdsbdb;
        const hx = await this.opts.http.json<HexdbAircraft>(`https://hexdb.io/api/v1/aircraft/${hex}`, {
          allowStatus: [404],
          timeoutMs: 6000,
        });
        return parseHexdbAircraft(hx.data);
      },
    );
  }

  private route(callsign: string, pos?: LatLon): Promise<FlightRoute | null> {
    return this.opts.cache.wrap(
      'route',
      callsign,
      (v: FlightRoute | null) => (v ? this.opts.routeTtlMs() : NEGATIVE_TTL_MS),
      async () => {
        const res = await this.limiter.schedule(() =>
          this.opts.http.json<AdsbdbCallsignResponse>(
            `https://api.adsbdb.com/v0/callsign/${encodeURIComponent(callsign)}`,
            {
              allowStatus: [404],
              timeoutMs: 6000,
            },
          ),
        );
        const fromAdsbdb = parseAdsbdbCallsign(res.data);
        if (fromAdsbdb) return fromAdsbdb;
        if (!pos) return null;
        try {
          const rs = await this.opts.http.json<unknown>('https://api.adsb.lol/api/0/routeset', {
            method: 'POST',
            body: { planes: [{ callsign, lat: pos.lat, lng: pos.lon }] },
            timeoutMs: 6000,
          });
          return parseRouteset(rs.data, callsign, pos);
        } catch {
          return null;
        }
      },
    );
  }
}
