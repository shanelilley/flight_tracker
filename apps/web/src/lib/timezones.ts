/**
 * Local-time helpers for the observer location and the time-zone overlay.
 *
 * The IANA zone name for any coordinate is resolved from the bundled
 * tz-lookup dataset (a compact GeoJSON of IANA zone boundaries), so the
 * overlay shows real civil time zones — not solar time — everywhere on the
 * map. Offsets are computed with Intl.DateTimeFormat (DST aware).
 */

import tzLookup from 'tz-lookup';

export interface ZoneInfo {
  /** IANA zone name, e.g. "Australia/Sydney". */
  name: string;
  /** Offset from UTC in minutes at the given instant (DST aware). */
  offsetMinutes: number;
  /** True when the offset differs from the zone's standard (non-DST) offset. */
  dst: boolean;
}

const zoneCache = new Map<string, string | undefined>();

/** Best-effort IANA zone for a coordinate, cached per ~0.1° cell. */
export function zoneAt(lat: number, lon: number): string | undefined {
  const key = `${Math.round(lat * 10)},${Math.round(lon * 10)}`;
  if (zoneCache.has(key)) return zoneCache.get(key);
  let name: string | undefined;
  try {
    name = tzLookup(lat, lon);
  } catch {
    name = undefined;
  }
  zoneCache.set(key, name);
  return name;
}

/** UTC offset in minutes for an IANA zone at a given instant. */
export function offsetAt(zone: string, ts: number): number {
  const dtf = new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const parts = dtf.formatToParts(new Date(ts));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  let hour = get('hour');
  if (hour === 24) hour = 0; // some engines render midnight as 24
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), hour, get('minute'), get('second'));
  return Math.round((asUtc - Math.floor(ts / 1000) * 1000) / 60_000);
}

/** Standard (January/July minimum) offset, used to detect DST. */
export function standardOffset(zone: string): number {
  const year = new Date().getUTCFullYear();
  const jan = offsetAt(zone, Date.UTC(year, 0, 15, 12));
  const jul = offsetAt(zone, Date.UTC(year, 6, 15, 12));
  return Math.min(jan, jul);
}

/** Resolve zone info for a coordinate; falls back to a longitude-based fixed offset. */
export function zoneInfoAt(lat: number, lon: number, ts = Date.now()): ZoneInfo {
  const name = zoneAt(lat, lon);
  if (name) {
    const offsetMinutes = offsetAt(name, ts);
    return { name, offsetMinutes, dst: offsetMinutes !== standardOffset(name) };
  }
  const offsetMinutes = Math.round((lon / 15) * 60);
  return { name: `UTC${formatOffset(offsetMinutes)}`, offsetMinutes, dst: false };
}

/** "+05:30" / "−03:00" style offset label. */
export function formatOffset(minutes: number): string {
  const sign = minutes < 0 ? '−' : '+';
  const abs = Math.abs(minutes);
  const h = String(Math.floor(abs / 60)).padStart(2, '0');
  const m = String(abs % 60).padStart(2, '0');
  return `${sign}${h}:${m}`;
}

/** "14:32" local time for a zone at an instant. */
export function localTime(zone: ZoneInfo, ts: number): string {
  const shifted = new Date(ts + zone.offsetMinutes * 60_000);
  const h = String(shifted.getUTCHours()).padStart(2, '0');
  const m = String(shifted.getUTCMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

/** "14 March" local date for a zone at an instant. */
export function localDate(zone: ZoneInfo, ts: number): string {
  const shifted = new Date(ts + zone.offsetMinutes * 60_000);
  return shifted.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
}

/** Daypart bucket for the local hour (0-23). */
export type Daypart = 'night' | 'dawn' | 'day' | 'dusk';

export function daypart(hour: number): Daypart {
  if (hour < 5) return 'night';
  if (hour < 8) return 'dawn';
  if (hour < 17) return 'day';
  if (hour < 20) return 'dusk';
  return 'night';
}

export const DAYPART_LABEL: Record<Daypart, string> = {
  night: 'Night — quiet skies',
  dawn: 'Early morning',
  day: 'Daytime — busy skies',
  dusk: 'Evening',
};

/**
 * Overlay grid: vertical meridians every `lonStep` degrees of longitude and
 * horizontal parallels every `latStep` degrees of latitude.
 */
export interface GridLine {
  kind: 'meridian' | 'parallel';
  /** Longitude (meridian) or latitude (parallel) in degrees. */
  value: number;
  /** Offset from UTC in minutes at the given instant. */
  offsetMinutes: number;
  /** IANA zone name for the sample point, when resolvable. */
  zone?: string;
}

/**
 * Real civil-time offset for a sample point: resolve the IANA zone from the
 * bundled boundary dataset and compute its DST-aware offset. Falls back to
 * the longitude-derived solar offset when the zone cannot be resolved
 * (open ocean, polar regions).
 */
function civilOffsetAt(lat: number, lon: number, ts: number): { offsetMinutes: number; zone?: string } {
  const zone = zoneAt(lat, lon);
  if (zone) {
    try {
      return { offsetMinutes: offsetAt(zone, ts), zone };
    } catch {
      /* fall through to solar */
    }
  }
  return { offsetMinutes: Math.round((lon / 15) * 60) };
}

export function gridLines(
  bounds: { west: number; south: number; east: number; north: number },
  lonStep: number,
  latStep: number,
  ts = Date.now(),
): GridLine[] {
  const out: GridLine[] = [];
  const west = Math.max(-180, bounds.west);
  const east = Math.min(180, bounds.east);
  const south = Math.max(-84, bounds.south);
  const north = Math.min(84, bounds.north);
  const midLat = Math.min(80, Math.max(-80, (south + north) / 2));
  const midLon = Math.min(180, Math.max(-180, (west + east) / 2));
  for (let lon = Math.ceil(west / lonStep) * lonStep; lon <= east; lon += lonStep) {
    // Sample at the map's centre latitude so meridian labels reflect the
    // zones actually in view, not a fixed latitude band.
    out.push({ kind: 'meridian', value: lon, ...civilOffsetAt(midLat, lon, ts) });
  }
  for (let lat = Math.ceil(south / latStep) * latStep; lat <= north; lat += latStep) {
    out.push({ kind: 'parallel', value: lat, ...civilOffsetAt(lat, midLon, ts) });
  }
  return out;
}

/** Choose a sensible grid step for the current zoom level. */
export function gridStep(zoom: number): { lonStep: number; latStep: number } {
  if (zoom >= 9) return { lonStep: 0.5, latStep: 0.25 };
  if (zoom >= 7) return { lonStep: 1, latStep: 0.5 };
  if (zoom >= 5) return { lonStep: 2, latStep: 1 };
  if (zoom >= 3.5) return { lonStep: 5, latStep: 2.5 };
  if (zoom >= 2) return { lonStep: 10, latStep: 5 };
  return { lonStep: 20, latStep: 10 };
}