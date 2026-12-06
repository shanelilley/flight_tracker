import {
  angleDiff,
  deadReckon,
  distanceM,
  normalizeDeg,
  normalizeLon,
  type Aircraft,
} from '@flight-tracker/shared';

/** Longest we will dead-reckon past the last known position. */
export const MAX_EXTRAP_S = 45;
/** Turn rates are only trusted for this long; afterwards the aircraft flies straight. */
export const TURN_CAP_S = 20;
/** Vertical rate is only extrapolated for this long. */
export const ALT_CAP_S = 20;
/** Duration of the ease from the previously displayed pose to a freshly reported one. */
export const BLEND_MS = 1500;
/** Jumps larger than this are snapped instead of blended. */
export const SNAP_M = 8000;

export interface Kinematics {
  lat: number;
  lon: number;
  altFt: number | null;
  gsKt: number;
  trackDeg: number;
  rateDps: number;
  vrateFpm: number;
  /** Server epoch ms at which the position was valid. */
  t: number;
  moving: boolean;
}

export interface Pose {
  lat: number;
  lon: number;
  altFt: number | null;
  trackDeg: number;
}

export interface Offset {
  dLat: number;
  dLon: number;
  dAlt: number;
  dTrack: number;
  start: number;
}

/** [lon, lat, altFt, epochMs] */
export type PredPoint = [number, number, number | null, number];

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
export const smoothstep = (x: number): number => {
  const t = clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
};

export function kinematicsOf(ac: Aircraft): Kinematics {
  const gsKt = ac.gsKt ?? 0;
  const trackDeg = ac.trackDeg ?? ac.trueHeadingDeg ?? ac.magHeadingDeg ?? 0;
  const hasTrack =
    ac.trackDeg !== undefined || ac.trueHeadingDeg !== undefined || ac.magHeadingDeg !== undefined;
  return {
    lat: ac.lat,
    lon: ac.lon,
    altFt: ac.onGround ? 0 : (ac.altBaroFt ?? ac.altGeomFt ?? null),
    gsKt,
    trackDeg,
    rateDps: clamp(ac.trackRateDps ?? 0, -6, 6),
    vrateFpm: ac.onGround ? 0 : (ac.geomRateFpm ?? ac.baroRateFpm ?? 0),
    t: ac.posTime,
    moving: hasTrack && (ac.onGround ? gsKt > 3 : gsKt > 1),
  };
}

function step(lat: number, lon: number, k: Kinematics, track: number, rate: number, dtS: number) {
  return deadReckon({ lat, lon, gsKt: k.gsKt, trackDeg: track, trackRateDps: rate }, dtS);
}

/** Dead-reckoned pose at server time `tMs`. */
export function poseAt(k: Kinematics, tMs: number): Pose {
  const dt = clamp((tMs - k.t) / 1000, 0, MAX_EXTRAP_S);
  if (!k.moving || dt <= 0) return { lat: k.lat, lon: k.lon, altFt: k.altFt, trackDeg: k.trackDeg };
  let p: { lat: number; lon: number; trackDeg: number };
  if (Math.abs(k.rateDps) >= 0.05) {
    const turnS = Math.min(dt, TURN_CAP_S);
    p = step(k.lat, k.lon, k, k.trackDeg, k.rateDps, turnS);
    if (dt > turnS) p = { ...step(p.lat, p.lon, k, p.trackDeg, 0, dt - turnS), trackDeg: p.trackDeg };
  } else {
    p = step(k.lat, k.lon, k, k.trackDeg, 0, dt);
  }
  const altFt = k.altFt === null ? null : Math.max(0, k.altFt + (k.vrateFpm * Math.min(dt, ALT_CAP_S)) / 60);
  return { lat: p.lat, lon: p.lon, altFt, trackDeg: normalizeDeg(p.trackDeg) };
}

/** Offset that makes the new model start exactly where the aircraft is currently drawn. */
export function makeOffset(shown: Pose, target: Pose, now: number): Offset | undefined {
  if (distanceM(shown, target) > SNAP_M) return undefined;
  const dAlt = shown.altFt !== null && target.altFt !== null ? shown.altFt - target.altFt : 0;
  const dLat = shown.lat - target.lat;
  const dLon = normalizeLon(shown.lon - target.lon);
  const dTrack = angleDiff(target.trackDeg, shown.trackDeg);
  if (Math.abs(dLat) < 1e-9 && Math.abs(dLon) < 1e-9 && Math.abs(dAlt) < 1 && Math.abs(dTrack) < 0.1)
    return undefined;
  return { dLat, dLon, dAlt, dTrack, start: now };
}

export function applyOffset(p: Pose, o: Offset | undefined, now: number): Pose {
  if (!o) return p;
  const x = (now - o.start) / BLEND_MS;
  if (x >= 1) return p;
  const w = 1 - smoothstep(x);
  return {
    lat: p.lat + o.dLat * w,
    lon: normalizeLon(p.lon + o.dLon * w),
    altFt: p.altFt === null ? null : p.altFt + o.dAlt * w,
    trackDeg: normalizeDeg(p.trackDeg + o.dTrack * w),
  };
}

/** Precomputes a timestamped predicted path, long enough to cover the extrapolation window. */
export function predictionPoints(k: Kinematics, horizonS: number): PredPoint[] {
  if (!k.moving || horizonS <= 0) return [];
  const stepS = horizonS <= 120 ? 5 : 10;
  const total = MAX_EXTRAP_S + horizonS;
  const out: PredPoint[] = [[k.lon, k.lat, k.altFt, k.t]];
  let lat = k.lat;
  let lon = k.lon;
  let track = k.trackDeg;
  for (let t = stepS; t <= total + 1e-6; t += stepS) {
    const rate = t <= TURN_CAP_S ? k.rateDps : 0;
    const p = step(lat, lon, k, track, Math.abs(rate) >= 0.05 ? rate : 0, stepS);
    lat = p.lat;
    lon = p.lon;
    track = p.trackDeg;
    const alt =
      k.altFt === null ? null : Math.max(0, k.altFt + (k.vrateFpm * Math.min(t, ALT_CAP_S * 3)) / 60);
    out.push([lon, lat, alt, k.t + t * 1000]);
  }
  return out;
}

/** Visible part of a precomputed prediction: from the current pose to `now + horizon`. */
export function slicePrediction(points: PredPoint[], pose: Pose, now: number, horizonS: number): PredPoint[] {
  if (points.length < 2) return [];
  const end = now + horizonS * 1000;
  const out: PredPoint[] = [[pose.lon, pose.lat, pose.altFt, now]];
  for (const p of points) {
    if (p[3] <= now) continue;
    if (p[3] > end) {
      const prev = out[out.length - 1]!;
      const f = (end - prev[3]) / (p[3] - prev[3]);
      if (f > 0)
        out.push([
          prev[0] + (p[0] - prev[0]) * f,
          prev[1] + (p[1] - prev[1]) * f,
          prev[2] === null || p[2] === null ? p[2] : prev[2] + (p[2] - prev[2]) * f,
          end,
        ]);
      break;
    }
    out.push(p);
  }
  return out.length > 1 ? out : [];
}
