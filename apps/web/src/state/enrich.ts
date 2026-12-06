import type { AircraftDetails, AircraftTrace, FlightRoute } from '@flight-tracker/shared';
import { QueryClient, useQuery } from '@tanstack/react-query';
import { api, ApiError } from '../lib/api';
import { live } from '../live/store';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { refetchOnWindowFocus: false, retry: 1, staleTime: 60_000 },
  },
});

/** Routes known for aircraft (by hex), read by the map scene every frame. */
export const routeCache = new Map<string, FlightRoute | null>();
let routeVersion = 0;
export const getRouteVersion = (): number => routeVersion;

function remember(hex: string, d: AircraftDetails): AircraftDetails {
  const prev = routeCache.get(hex);
  const next = d.route?.origin || d.route?.destination ? d.route : null;
  if (prev !== next) {
    routeCache.set(hex, next ?? null);
    routeVersion++;
  }
  return d;
}

const detailsKey = (hex: string, callsign?: string) => ['details', hex, callsign?.trim() ?? ''] as const;

function fetchDetails(hex: string): Promise<AircraftDetails> {
  const t = live.tracks.get(hex);
  const pose = t?.pose;
  return api
    .details(hex, { callsign: t?.ac.callsign, lat: pose?.lat ?? t?.ac.lat, lon: pose?.lon ?? t?.ac.lon })
    .then((d) => remember(hex, d));
}

export function useDetails(hex: string | undefined, callsign: string | undefined) {
  return useQuery({
    queryKey: detailsKey(hex ?? '', callsign),
    queryFn: () => fetchDetails(hex!),
    enabled: !!hex,
    staleTime: 10 * 60_000,
    gcTime: 30 * 60_000,
  });
}

export function useTrace(hex: string | undefined) {
  return useQuery<AircraftTrace>({
    queryKey: ['trace', hex ?? ''],
    queryFn: () => api.trace(hex!),
    enabled: !!hex,
    staleTime: 30_000,
    refetchInterval: 60_000,
    retry: (count, err) => !(err instanceof ApiError && err.status === 503) && count < 1,
  });
}

/** Fetch details for aircraft in the background (used when routes are shown for everyone). */
const inflight = new Set<string>();
const attempted = new Map<string, number>();

export function prefetchRoutes(hexes: string[], max = 2): void {
  const now = Date.now();
  for (const hex of hexes) {
    if (inflight.size >= max) return;
    if (routeCache.has(hex) || inflight.has(hex)) continue;
    if ((attempted.get(hex) ?? 0) > now - 5 * 60_000) continue;
    const t = live.tracks.get(hex);
    if (!t?.ac.callsign) continue;
    attempted.set(hex, now);
    inflight.add(hex);
    void queryClient
      .fetchQuery({
        queryKey: detailsKey(hex, t.ac.callsign),
        queryFn: () => fetchDetails(hex),
        staleTime: 10 * 60_000,
      })
      .catch(() => routeCache.set(hex, null))
      .finally(() => inflight.delete(hex));
  }
}
