export const EARTH_RADIUS_M = 6_371_008.8;
export const METERS_PER_NM = 1852;
export const FEET_PER_METER = 3.280839895;
export const KT_TO_MPS = METERS_PER_NM / 3600;
/** Effective earth radius factor for standard atmospheric refraction. */
const REFRACTION_K = 4 / 3;

const toRad = (deg: number): number => (deg * Math.PI) / 180;
const toDeg = (rad: number): number => (rad * 180) / Math.PI;

export interface LatLon {
  lat: number;
  lon: number;
}

export const normalizeDeg = (deg: number): number => ((deg % 360) + 360) % 360;

export const normalizeLon = (lon: number): number => ((((lon + 180) % 360) + 360) % 360) - 180;

/** Smallest signed difference b - a in degrees, in the range (-180, 180]. */
export function angleDiff(a: number, b: number): number {
  const d = normalizeDeg(b - a);
  return d > 180 ? d - 360 : d;
}

/** Great-circle distance in metres (haversine). */
export function distanceM(a: LatLon, b: LatLon): number {
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

export const distanceNm = (a: LatLon, b: LatLon): number => distanceM(a, b) / METERS_PER_NM;

/** Initial great-circle bearing from a to b in degrees [0, 360). */
export function bearingDeg(a: LatLon, b: LatLon): number {
  const φ1 = toRad(a.lat);
  const φ2 = toRad(b.lat);
  const Δλ = toRad(b.lon - a.lon);
  const y = Math.sin(Δλ) * Math.cos(φ2);
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);
  return normalizeDeg(toDeg(Math.atan2(y, x)));
}

/** Point reached travelling `distM` metres from `origin` on initial bearing `brgDeg`. */
export function destinationPoint(origin: LatLon, brgDeg: number, distM: number): LatLon {
  const δ = distM / EARTH_RADIUS_M;
  const θ = toRad(brgDeg);
  const φ1 = toRad(origin.lat);
  const λ1 = toRad(origin.lon);
  const sinφ2 = Math.sin(φ1) * Math.cos(δ) + Math.cos(φ1) * Math.sin(δ) * Math.cos(θ);
  const φ2 = Math.asin(Math.max(-1, Math.min(1, sinφ2)));
  const y = Math.sin(θ) * Math.sin(δ) * Math.cos(φ1);
  const x = Math.cos(δ) - Math.sin(φ1) * sinφ2;
  const λ2 = λ1 + Math.atan2(y, x);
  return { lat: toDeg(φ2), lon: normalizeLon(toDeg(λ2)) };
}

/**
 * Elevation angle (degrees above the horizon) of a target at `targetAltM` seen from an observer at
 * `observerAltM`, separated by a ground distance of `groundDistM`. Accounts for earth curvature
 * and standard refraction.
 */
export function elevationAngleDeg(groundDistM: number, targetAltM: number, observerAltM = 0): number {
  const dh = targetAltM - observerAltM;
  if (groundDistM < 1) return dh >= 0 ? 90 : -90;
  const drop = (groundDistM * groundDistM) / (2 * EARTH_RADIUS_M * REFRACTION_K);
  return toDeg(Math.atan2(dh - drop, groundDistM));
}

/** Straight-line (slant) range from observer to target in metres. */
export function slantRangeM(groundDistM: number, targetAltM: number, observerAltM = 0): number {
  return Math.hypot(groundDistM, targetAltM - observerAltM);
}

/** Intermediate points along the great circle between a and b (inclusive). */
export function greatCirclePoints(a: LatLon, b: LatLon, segments = 64): LatLon[] {
  const φ1 = toRad(a.lat);
  const λ1 = toRad(a.lon);
  const φ2 = toRad(b.lat);
  const λ2 = toRad(b.lon);
  const δ = distanceM(a, b) / EARTH_RADIUS_M;
  if (δ < 1e-9) return [a, b];
  const pts: LatLon[] = [];
  let prevLon = a.lon;
  for (let i = 0; i <= segments; i++) {
    const f = i / segments;
    const A = Math.sin((1 - f) * δ) / Math.sin(δ);
    const B = Math.sin(f * δ) / Math.sin(δ);
    const x = A * Math.cos(φ1) * Math.cos(λ1) + B * Math.cos(φ2) * Math.cos(λ2);
    const y = A * Math.cos(φ1) * Math.sin(λ1) + B * Math.cos(φ2) * Math.sin(λ2);
    const z = A * Math.sin(φ1) + B * Math.sin(φ2);
    let lon = toDeg(Math.atan2(y, x));
    // Unwrap longitude so paths crossing the antimeridian render continuously.
    while (lon - prevLon > 180) lon -= 360;
    while (lon - prevLon < -180) lon += 360;
    prevLon = lon;
    pts.push({ lat: toDeg(Math.atan2(z, Math.hypot(x, y))), lon });
  }
  return pts;
}

/** Signed cross-track distance (metres) of point p from the great circle a→b. */
export function crossTrackDistanceM(a: LatLon, b: LatLon, p: LatLon): number {
  const δ13 = distanceM(a, p) / EARTH_RADIUS_M;
  const θ13 = toRad(bearingDeg(a, p));
  const θ12 = toRad(bearingDeg(a, b));
  return Math.asin(Math.sin(δ13) * Math.sin(θ13 - θ12)) * EARTH_RADIUS_M;
}

/** Distance (metres) from a along the great circle a→b to the closest point to p. */
export function alongTrackDistanceM(a: LatLon, b: LatLon, p: LatLon): number {
  const δ13 = distanceM(a, p) / EARTH_RADIUS_M;
  const δxt = crossTrackDistanceM(a, b, p) / EARTH_RADIUS_M;
  const cos = Math.cos(δ13) / Math.cos(δxt);
  const along = Math.acos(Math.max(-1, Math.min(1, cos)));
  const θ13 = toRad(bearingDeg(a, p));
  const θ12 = toRad(bearingDeg(a, b));
  return Math.sign(Math.cos(θ12 - θ13)) * along * EARTH_RADIUS_M;
}

export interface KinematicState extends LatLon {
  /** Ground speed in knots. */
  gsKt: number;
  /** Track in degrees. */
  trackDeg: number;
  /** Turn rate in degrees per second (positive = right). */
  trackRateDps?: number;
}

/**
 * Dead-reckons a position forward by `dtS` seconds. Turns are integrated in small steps so curved
 * paths stay accurate. Turn integration is capped at one full circle.
 */
export function deadReckon(state: KinematicState, dtS: number): LatLon & { trackDeg: number } {
  const speed = state.gsKt * KT_TO_MPS;
  const rate = state.trackRateDps ?? 0;
  if (dtS <= 0 || speed <= 0) return { lat: state.lat, lon: state.lon, trackDeg: state.trackDeg };
  if (Math.abs(rate) < 0.05) {
    const p = destinationPoint(state, state.trackDeg, speed * dtS);
    return { ...p, trackDeg: state.trackDeg };
  }
  const turnLimitS = 360 / Math.abs(rate);
  const turnS = Math.min(dtS, turnLimitS);
  const steps = Math.max(1, Math.min(120, Math.ceil(turnS / 2)));
  const stepS = turnS / steps;
  let pos: LatLon = { lat: state.lat, lon: state.lon };
  let track = state.trackDeg;
  for (let i = 0; i < steps; i++) {
    const midTrack = track + (rate * stepS) / 2;
    pos = destinationPoint(pos, midTrack, speed * stepS);
    track += rate * stepS;
  }
  if (dtS > turnS) pos = destinationPoint(pos, track, speed * (dtS - turnS));
  return { ...pos, trackDeg: normalizeDeg(track) };
}

/** Samples a predicted path of `durationS` seconds, returning `[lon, lat]` pairs. */
export function predictPath(state: KinematicState, durationS: number, stepS = 5): Array<[number, number]> {
  const out: Array<[number, number]> = [[state.lon, state.lat]];
  for (let t = stepS; t <= durationS + 1e-6; t += stepS) {
    const p = deadReckon(state, t);
    out.push([p.lon, p.lat]);
  }
  return out;
}

export interface ClosestApproach {
  /** Seconds from now until closest approach (0 if already receding). */
  inS: number;
  /** Horizontal distance at closest approach (metres). */
  distM: number;
  receding: boolean;
}

/**
 * Closest horizontal approach of a target moving in a straight line relative to an observer,
 * using a local tangent plane (accurate for the short ranges used for spotting).
 */
export function closestApproach(observer: LatLon, target: KinematicState): ClosestApproach {
  const d = distanceM(observer, target);
  const brg = toRad(bearingDeg(observer, target));
  const px = d * Math.sin(brg);
  const py = d * Math.cos(brg);
  const speed = target.gsKt * KT_TO_MPS;
  const vx = speed * Math.sin(toRad(target.trackDeg));
  const vy = speed * Math.cos(toRad(target.trackDeg));
  const v2 = vx * vx + vy * vy;
  if (v2 < 1e-6) return { inS: 0, distM: d, receding: true };
  const t = -(px * vx + py * vy) / v2;
  if (t <= 0) return { inS: 0, distM: d, receding: true };
  return { inS: t, distM: Math.hypot(px + vx * t, py + vy * t), receding: false };
}

/** Geodesic circle around a point as `[lon, lat]` pairs (closed ring). */
export function circleRing(center: LatLon, radiusM: number, segments = 128): Array<[number, number]> {
  const ring: Array<[number, number]> = [];
  for (let i = 0; i <= segments; i++) {
    const p = destinationPoint(center, (i / segments) * 360, radiusM);
    ring.push([p.lon, p.lat]);
  }
  return ring;
}

const COMPASS_16 = [
  'N',
  'NNE',
  'NE',
  'ENE',
  'E',
  'ESE',
  'SE',
  'SSE',
  'S',
  'SSW',
  'SW',
  'WSW',
  'W',
  'WNW',
  'NW',
  'NNW',
] as const;

const COMPASS_NAMES: Record<string, string> = {
  N: 'north',
  NNE: 'north-northeast',
  NE: 'northeast',
  ENE: 'east-northeast',
  E: 'east',
  ESE: 'east-southeast',
  SE: 'southeast',
  SSE: 'south-southeast',
  S: 'south',
  SSW: 'south-southwest',
  SW: 'southwest',
  WSW: 'west-southwest',
  W: 'west',
  WNW: 'west-northwest',
  NW: 'northwest',
  NNW: 'north-northwest',
};

export function compassPoint(deg: number): string {
  return COMPASS_16[Math.round(normalizeDeg(deg) / 22.5) % 16] ?? 'N';
}

export function compassName(deg: number): string {
  return COMPASS_NAMES[compassPoint(deg)] ?? 'north';
}

/** Converts a bounding box radius around a point into lat/lon bounds. */
export function boundsAround(
  center: LatLon,
  radiusM: number,
): { south: number; north: number; west: number; east: number } {
  const dLat = toDeg(radiusM / EARTH_RADIUS_M);
  const cosLat = Math.max(0.01, Math.cos(toRad(center.lat)));
  const dLon = toDeg(radiusM / (EARTH_RADIUS_M * cosLat));
  return {
    south: Math.max(-90, center.lat - dLat),
    north: Math.min(90, center.lat + dLat),
    west: center.lon - dLon,
    east: center.lon + dLon,
  };
}
