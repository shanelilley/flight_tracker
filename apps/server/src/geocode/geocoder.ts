import { distanceM, formatCoordinates, parseCoordinates, type GeocodeResult } from '@flight-tracker/shared';
import type { HttpClient } from '../lib/http';
import { RateLimiter } from '../lib/limiter';
import type { Cache } from '../store/cache';

interface PhotonProperties {
  name?: string;
  housenumber?: string;
  street?: string;
  locality?: string;
  district?: string;
  city?: string;
  county?: string;
  state?: string;
  country?: string;
  countrycode?: string;
  postcode?: string;
  osm_key?: string;
  osm_value?: string;
  type?: string;
}

interface PhotonResponse {
  features?: Array<{ properties?: PhotonProperties; geometry?: { coordinates?: [number, number] } }>;
}

interface NominatimResult {
  lat: string;
  lon: string;
  display_name?: string;
  name?: string;
  type?: string;
  category?: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Turns Photon properties into a primary label and a secondary detail line. */
export function photonLabel(p: PhotonProperties): { label: string; detail?: string } {
  const streetLine = [p.housenumber, p.street].filter(Boolean).join(' ') || undefined;
  const label =
    p.name ??
    streetLine ??
    p.locality ??
    p.district ??
    p.city ??
    p.county ??
    p.state ??
    p.country ??
    'Unnamed place';
  const parts = [p.name ? streetLine : undefined, p.locality, p.district, p.city, p.state, p.country].filter(
    (x): x is string => !!x && x !== label,
  );
  const detail = [...new Set(parts)].join(', ');
  return { label, detail: detail || undefined };
}

export function normalizePhoton(body: PhotonResponse | null): GeocodeResult[] {
  const out: GeocodeResult[] = [];
  for (const f of body?.features ?? []) {
    const c = f.geometry?.coordinates;
    if (!c || !Number.isFinite(c[0]) || !Number.isFinite(c[1])) continue;
    const { label, detail } = photonLabel(f.properties ?? {});
    out.push({ label, detail, lat: c[1], lon: c[0], kind: f.properties?.osm_value, source: 'photon' });
  }
  return out;
}

// prettier-ignore
const MOCK_PLACES: GeocodeResult[] = [
  { label: 'Sydney Opera House', detail: 'Bennelong Point, Sydney, New South Wales, Australia', lat: -33.8572, lon: 151.2151, kind: 'arts_centre', source: 'mock' },
  { label: 'Sydney Airport', detail: 'Mascot, Sydney, New South Wales, Australia', lat: -33.9461, lon: 151.177, kind: 'aerodrome', source: 'mock' },
  { label: 'Melbourne', detail: 'Victoria, Australia', lat: -37.8142, lon: 144.9632, kind: 'city', source: 'mock' },
  { label: 'Brisbane', detail: 'Queensland, Australia', lat: -27.4698, lon: 153.0251, kind: 'city', source: 'mock' },
  { label: 'London Heathrow Airport', detail: 'Hounslow, London, England, United Kingdom', lat: 51.47, lon: -0.4543, kind: 'aerodrome', source: 'mock' },
  { label: 'Times Square', detail: 'Manhattan, New York, United States', lat: 40.758, lon: -73.9855, kind: 'attraction', source: 'mock' },
  { label: 'Eiffel Tower', detail: 'Paris, Île-de-France, France', lat: 48.8584, lon: 2.2945, kind: 'attraction', source: 'mock' },
  { label: 'Frankfurt am Main', detail: 'Hesse, Germany', lat: 50.1109, lon: 8.6821, kind: 'city', source: 'mock' },
];

export interface GeocoderOptions {
  http: HttpClient;
  cache: Cache;
  mock: boolean;
  nominatimFallback: boolean;
}

export class Geocoder {
  private readonly nominatimLimiter = new RateLimiter(1100);

  constructor(private readonly opts: GeocoderOptions) {}

  /** Coordinates are parsed locally; anything else goes to Photon (and optionally Nominatim). */
  async search(query: string, near?: { lat: number; lon: number }, limit = 8): Promise<GeocodeResult[]> {
    const q = query.trim();
    if (!q) return [];
    const coords = parseCoordinates(q);
    if (coords) {
      return [
        {
          label: formatCoordinates(coords),
          detail: 'GPS coordinates',
          lat: coords.lat,
          lon: coords.lon,
          kind: 'coordinates',
          source: 'coordinates',
        },
      ];
    }
    if (this.opts.mock) {
      const needle = q.toLowerCase();
      return MOCK_PLACES.filter((p) => `${p.label} ${p.detail}`.toLowerCase().includes(needle)).slice(
        0,
        limit,
      );
    }
    const bias = near ? `${near.lat.toFixed(2)},${near.lon.toFixed(2)}` : '';
    return this.opts.cache.wrap(
      'geocode',
      `${q.toLowerCase()}|${bias}|${limit}`,
      (v: GeocodeResult[]) => (v.length ? DAY_MS : 10 * 60_000),
      async () => {
        let results: GeocodeResult[] = [];
        let photonError: unknown;
        try {
          results = await this.photon(q, near, limit);
        } catch (err) {
          photonError = err;
        }
        if (!results.length && this.opts.nominatimFallback) results = await this.nominatim(q, limit);
        else if (photonError) throw photonError;
        return results;
      },
    );
  }

  async reverse(lat: number, lon: number): Promise<GeocodeResult | null> {
    if (this.opts.mock) {
      const nearest = [...MOCK_PLACES].sort(
        (a, b) => distanceM(a, { lat, lon }) - distanceM(b, { lat, lon }),
      )[0];
      return nearest && distanceM(nearest, { lat, lon }) < 20_000 ? nearest : null;
    }
    return this.opts.cache.wrap('reverse', `${lat.toFixed(4)},${lon.toFixed(4)}`, DAY_MS, async () => {
      const url = new URL('https://photon.komoot.io/reverse');
      url.searchParams.set('lat', String(lat));
      url.searchParams.set('lon', String(lon));
      url.searchParams.set('lang', 'en');
      const res = await this.opts.http.json<PhotonResponse>(url, { timeoutMs: 6000 });
      return normalizePhoton(res.data)[0] ?? null;
    });
  }

  private async photon(
    q: string,
    near: { lat: number; lon: number } | undefined,
    limit: number,
  ): Promise<GeocodeResult[]> {
    const url = new URL('https://photon.komoot.io/api/');
    url.searchParams.set('q', q);
    url.searchParams.set('limit', String(limit));
    url.searchParams.set('lang', 'en');
    if (near) {
      url.searchParams.set('lat', near.lat.toFixed(3));
      url.searchParams.set('lon', near.lon.toFixed(3));
    }
    const res = await this.opts.http.json<PhotonResponse>(url, { timeoutMs: 6000 });
    return normalizePhoton(res.data);
  }

  private async nominatim(q: string, limit: number): Promise<GeocodeResult[]> {
    const url = new URL('https://nominatim.openstreetmap.org/search');
    url.searchParams.set('q', q);
    url.searchParams.set('format', 'jsonv2');
    url.searchParams.set('limit', String(Math.min(limit, 5)));
    const res = await this.nominatimLimiter.schedule(() =>
      this.opts.http.json<NominatimResult[]>(url, { timeoutMs: 8000 }),
    );
    return (res.data ?? []).map((r) => {
      const [first, ...rest] = (r.display_name ?? r.name ?? 'Unnamed place').split(', ');
      return {
        label: r.name || first || 'Unnamed place',
        detail: (r.name ? [first, ...rest].filter((x) => x !== r.name) : rest).join(', ') || undefined,
        lat: Number(r.lat),
        lon: Number(r.lon),
        kind: r.type,
        source: 'nominatim' as const,
      };
    });
  }
}
