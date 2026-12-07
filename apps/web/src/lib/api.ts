import type {
  AircraftDetails,
  AircraftTrace,
  Airport,
  GeocodeResult,
  LatLon,
  ProviderStatus,
  SavedLocation,
  Settings,
} from '@flight-tracker/shared';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (init.body) headers['Content-Type'] = 'application/json';
  const res = await fetch(path, {
    ...init,
    headers: { ...headers, ...(init.headers as Record<string, string>) },
  });
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  let body: unknown;
  try {
    body = text ? JSON.parse(text) : undefined;
  } catch {
    body = undefined;
  }
  if (!res.ok) {
    const message = (body as { error?: string } | undefined)?.error ?? res.statusText ?? 'Request failed';
    throw new ApiError(res.status, message);
  }
  return body as T;
}

const qs = (params: Record<string, string | number | boolean | undefined>): string => {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') sp.set(k, String(v));
  return sp.toString();
};

export interface Attribution {
  label: string;
  url: string;
}

export interface AppConfig {
  name: string;
  version: string;
  mock: boolean;
  providers: ProviderStatus[];
  attributions: Attribution[];
}

export interface LocationInput {
  label: string;
  query: string;
  lat: number;
  lon: number;
  radiusNm: number;
}

export interface Bbox {
  south: number;
  west: number;
  north: number;
  east: number;
}

const json = (body: unknown): RequestInit['body'] => JSON.stringify(body);

export const api = {
  config: () => request<AppConfig>('/api/config'),
  providers: () => request<ProviderStatus[]>('/api/providers'),

  settings: () => request<Settings>('/api/settings'),
  saveSettings: (patch: Partial<Settings>, opts: { keepalive?: boolean } = {}) =>
    request<Settings>('/api/settings', { method: 'PUT', body: json(patch), keepalive: opts.keepalive }),
  resetSettings: () => request<Settings>('/api/settings', { method: 'DELETE' }),

  locations: () => request<SavedLocation[]>('/api/locations'),
  useLocation: (input: LocationInput) =>
    request<SavedLocation>('/api/locations', { method: 'POST', body: json(input) }),
  patchLocation: (id: number, patch: Partial<Pick<SavedLocation, 'label' | 'pinned' | 'radiusNm'>>) =>
    request<SavedLocation>(`/api/locations/${id}`, { method: 'PATCH', body: json(patch) }),
  deleteLocation: (id: number) => request<void>(`/api/locations/${id}`, { method: 'DELETE' }),
  clearRecent: () => request<{ removed: number }>('/api/locations', { method: 'DELETE' }),

  geocode: (q: string, near?: LatLon, signal?: AbortSignal) =>
    request<GeocodeResult[]>(`/api/geocode?${qs({ q, lat: near?.lat, lon: near?.lon, limit: 7 })}`, {
      signal,
    }),
  reverse: (lat: number, lon: number) => request<GeocodeResult>(`/api/reverse?${qs({ lat, lon })}`),

  airports: (b: Bbox, small: boolean, signal?: AbortSignal) =>
    request<Airport[]>(`/api/airports?${qs({ ...b, small: small ? 1 : 0, limit: 1500 })}`, { signal }),

  details: (hex: string, ctx: { callsign?: string; lat?: number; lon?: number }) =>
    request<AircraftDetails>(
      `/api/aircraft/${hex}/details?${qs({
        callsign: ctx.callsign?.trim() || undefined,
        lat: ctx.lat?.toFixed(4),
        lon: ctx.lon?.toFixed(4),
      })}`,
    ),
  trace: (hex: string) => request<AircraftTrace>(`/api/aircraft/${hex}/trace`),
};
