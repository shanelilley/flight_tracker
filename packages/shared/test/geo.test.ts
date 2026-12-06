import { describe, expect, it } from 'vitest';
import {
  alongTrackDistanceM,
  angleDiff,
  bearingDeg,
  closestApproach,
  compassPoint,
  crossTrackDistanceM,
  deadReckon,
  destinationPoint,
  distanceNm,
  elevationAngleDeg,
  greatCirclePoints,
  normalizeLon,
  predictPath,
} from '../src/geo';

const SYD = { lat: -33.9461, lon: 151.1772 };
const MEL = { lat: -37.6733, lon: 144.8433 };

describe('geo', () => {
  it('computes great-circle distance and bearing', () => {
    expect(distanceNm(SYD, MEL)).toBeCloseTo(381, 0);
    expect(bearingDeg(SYD, MEL)).toBeCloseTo(232.2, 0);
  });

  it('round-trips destinationPoint with distance and bearing', () => {
    const p = destinationPoint(SYD, 73, 50_000);
    expect(distanceNm(SYD, p) * 1852).toBeCloseTo(50_000, -1);
    expect(bearingDeg(SYD, p)).toBeCloseTo(73, 1);
  });

  it('normalises angles and longitudes', () => {
    expect(angleDiff(350, 10)).toBe(20);
    expect(angleDiff(10, 350)).toBe(-20);
    expect(normalizeLon(190)).toBe(-170);
    expect(normalizeLon(-190)).toBe(170);
  });

  it('gives 90° straight overhead and accounts for earth curvature', () => {
    expect(elevationAngleDeg(0, 3000)).toBe(90);
    expect(elevationAngleDeg(10_000, 10_000)).toBeCloseTo(45, 0);
    // A 35,000 ft aircraft 200 nm away is barely above the horizon.
    const far = elevationAngleDeg(200 * 1852, 35_000 / 3.2808);
    expect(far).toBeLessThan(1);
    expect(far).toBeGreaterThan(-1);
  });

  it('dead-reckons straight and turning flight', () => {
    const straight = deadReckon({ ...SYD, gsKt: 360, trackDeg: 90 }, 60);
    expect(distanceNm(SYD, straight)).toBeCloseTo(6, 1);
    expect(straight.trackDeg).toBe(90);

    // Standard rate turn (3°/s) for 30 s turns 90°.
    const turning = deadReckon({ ...SYD, gsKt: 120, trackDeg: 0, trackRateDps: 3 }, 30);
    expect(turning.trackDeg).toBeCloseTo(90, 5);
    // Chord of a quarter circle is shorter than the distance flown.
    expect(distanceNm(SYD, turning)).toBeLessThan(1);
  });

  it('caps turn integration at one full circle', () => {
    const p = deadReckon({ ...SYD, gsKt: 100, trackDeg: 45, trackRateDps: 6 }, 600);
    expect(p.trackDeg).toBeCloseTo(45, 5);
  });

  it('samples a predicted path including the start point', () => {
    const path = predictPath({ ...SYD, gsKt: 200, trackDeg: 180 }, 60, 10);
    expect(path).toHaveLength(7);
    expect(path[0]).toEqual([SYD.lon, SYD.lat]);
    expect(path[6]![1]).toBeLessThan(SYD.lat);
  });

  it('finds the closest approach of an inbound aircraft', () => {
    const start = destinationPoint(SYD, 270, 10 * 1852);
    const ca = closestApproach(SYD, { ...start, gsKt: 360, trackDeg: 90 });
    expect(ca.receding).toBe(false);
    expect(ca.inS).toBeCloseTo(100, -1);
    expect(ca.distM).toBeLessThan(100);

    const away = closestApproach(SYD, { ...start, gsKt: 360, trackDeg: 270 });
    expect(away.receding).toBe(true);
  });

  it('measures cross-track and along-track distances', () => {
    const a = { lat: 0, lon: 0 };
    const b = { lat: 0, lon: 10 };
    const p = { lat: 1, lon: 5 };
    expect(Math.abs(crossTrackDistanceM(a, b, p)) / 1852).toBeCloseTo(60, 0);
    expect(alongTrackDistanceM(a, b, p) / 1852).toBeCloseTo(300, -1);
  });

  it('unwraps great circles across the antimeridian', () => {
    const pts = greatCirclePoints({ lat: -33.9, lon: 151.2 }, { lat: 21.3, lon: -157.9 }, 32);
    for (let i = 1; i < pts.length; i++) {
      expect(Math.abs(pts[i]!.lon - pts[i - 1]!.lon)).toBeLessThan(10);
    }
    expect(pts.at(-1)!.lon).toBeCloseTo(-157.9 + 360, 5);
  });

  it('maps bearings to compass points', () => {
    expect(compassPoint(0)).toBe('N');
    expect(compassPoint(44)).toBe('NE');
    expect(compassPoint(359)).toBe('N');
    expect(compassPoint(200)).toBe('SSW');
  });
});
