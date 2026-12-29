import { bearingDeg, destinationPoint, type LatLon } from '@flight-tracker/shared';
import type { Disaster, PathPoint, PathStatus } from './types';

export interface Sample {
  t: number;
  lat: number;
  lon: number;
  altFt: number;
  trackDeg: number;
  status: PathStatus;
}

/**
 * Interpolates the disaster's path at replay time t.
 *
 * The curated paths are coarse reconstructions, so the interpolation is deliberately simple: linear in
 * position and altitude between the bracketing points, with the status of the segment arriving at the
 * next point. Outside the path the first/last point is returned.
 */
export function sampleAt(d: Disaster, t: number): Sample {
  const path = d.path;
  const first = path[0]!;
  const last = path[path.length - 1]!;
  if (t <= first.t) return point(first, first.status, first.t);
  if (t >= last.t) return point(last, last.status, last.t);

  let lo = 0;
  let hi = path.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (path[mid]!.t <= t) lo = mid;
    else hi = mid;
  }
  const a = path[lo]!;
  const b = path[hi]!;
  const f = b.t === a.t ? 0 : (t - a.t) / (b.t - a.t);
  const lat = a.lat + (b.lat - a.lat) * f;
  const lon = a.lon + (b.lon - a.lon) * f;
  const altFt = a.altFt + (b.altFt - a.altFt) * f;
  const trackDeg = bearingDeg(a, b);
  return { t, lat, lon, altFt, trackDeg, status: b.status };
}

function point(p: PathPoint, status: PathStatus, t: number): Sample {
  return { t, lat: p.lat, lon: p.lon, altFt: p.altFt, trackDeg: 0, status };
}

/** A point a little ahead of the sample, used to derive the on-screen heading of the aircraft icon. */
export function aheadOf(s: Sample, metres = 20_000): LatLon {
  return destinationPoint(s, s.trackDeg, metres);
}

/** Index of the last timeline event at or before t, or -1 before the first. */
export function eventIndexAt(d: Disaster, t: number): number {
  let idx = -1;
  d.timeline.forEach((e, i) => {
    if (e.t <= t) idx = i;
  });
  return idx;
}

/** "13:01:08 UTC" style clock for a replay timestamp. */
export function formatUtc(t: number, withSeconds = false): string {
  const iso = new Date(t).toISOString();
  return `${iso.slice(11, withSeconds ? 19 : 16)} UTC`;
}

/** The phase label shown beside the replay clock. */
export function phaseAt(d: Disaster, t: number): string {
  const idx = eventIndexAt(d, t);
  if (idx < 0) return 'On the ground';
  const ev = d.timeline[idx]!;
  return ev.title;
}