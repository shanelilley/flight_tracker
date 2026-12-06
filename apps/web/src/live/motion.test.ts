import { distanceM } from '@flight-tracker/shared';
import { describe, expect, it } from 'vitest';
import {
  ALT_CAP_S,
  BLEND_MS,
  MAX_EXTRAP_S,
  TURN_CAP_S,
  applyOffset,
  makeOffset,
  poseAt,
  predictionPoints,
  slicePrediction,
  type Kinematics,
} from './motion';

const T0 = 1_700_000_000_000;
const k = (over: Partial<Kinematics> = {}): Kinematics => ({
  lat: -33.9,
  lon: 151.2,
  altFt: 10_000,
  gsKt: 360,
  trackDeg: 90,
  rateDps: 0,
  vrateFpm: 0,
  t: T0,
  moving: true,
  ...over,
});

describe('poseAt', () => {
  it('dead-reckons along the track at ground speed', () => {
    const p = poseAt(k(), T0 + 10_000);
    // 360 kt = 185.2 m/s
    expect(distanceM(k(), p)).toBeCloseTo(1852, -1);
    expect(p.lon).toBeGreaterThan(151.2);
  });

  it('stops extrapolating after MAX_EXTRAP_S', () => {
    const capped = poseAt(k(), T0 + MAX_EXTRAP_S * 1000);
    const later = poseAt(k(), T0 + (MAX_EXTRAP_S + 60) * 1000);
    expect(later).toEqual(capped);
  });

  it('only trusts turn and climb rates for a limited time', () => {
    const p = poseAt(k({ rateDps: 3, vrateFpm: 1200 }), T0 + 40_000);
    expect(p.trackDeg).toBeCloseTo(90 + 3 * TURN_CAP_S, 5);
    expect(p.altFt).toBeCloseTo(10_000 + (1200 / 60) * ALT_CAP_S, 5);
  });

  it('holds stationary aircraft in place', () => {
    const still = k({ moving: false });
    expect(poseAt(still, T0 + 30_000)).toMatchObject({ lat: still.lat, lon: still.lon });
  });
});

describe('position blending', () => {
  const shown = { lat: -33.9, lon: 151.2, altFt: 10_000, trackDeg: 350 };
  const target = { lat: -33.902, lon: 151.203, altFt: 10_200, trackDeg: 10 };

  it('starts exactly at the drawn pose and converges on the new one', () => {
    const off = makeOffset(shown, target, T0);
    const start = applyOffset(target, off, T0);
    expect(start.lat).toBeCloseTo(shown.lat, 9);
    expect(start.lon).toBeCloseTo(shown.lon, 9);
    expect(start.altFt).toBeCloseTo(shown.altFt, 6);
    expect(applyOffset(target, off, T0 + BLEND_MS)).toEqual(target);
  });

  it('turns the short way across north', () => {
    const off = makeOffset(shown, target, T0);
    const mid = applyOffset(target, off, T0 + BLEND_MS / 2).trackDeg;
    expect(mid < 10 || mid > 350).toBe(true);
  });

  it('snaps instead of blending across large jumps', () => {
    expect(makeOffset(shown, { ...target, lat: -34.5 }, T0)).toBeUndefined();
  });
});

describe('slicePrediction', () => {
  it('runs from the current pose to exactly now + horizon', () => {
    const kin = k();
    const pts = predictionPoints(kin, 60);
    const now = T0 + 7_000;
    const pose = poseAt(kin, now);
    const slice = slicePrediction(pts, pose, now, 60);
    expect(slice[0]).toEqual([pose.lon, pose.lat, pose.altFt, now]);
    expect(slice.at(-1)![3]).toBe(now + 60_000);
    // The interpolated end point is 67 s of flight (7 s elapsed + 60 s horizon) from the reported position.
    const end = slice.at(-1)!;
    expect(distanceM(kin, { lat: end[1], lon: end[0] })).toBeCloseTo(185.2 * 67, -1);
  });

  it('is empty for aircraft that are not moving', () => {
    expect(predictionPoints(k({ moving: false }), 60)).toEqual([]);
  });
});
