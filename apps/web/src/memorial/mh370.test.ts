import { describe, expect, it } from 'vitest';
import {
  angularDistanceDeg,
  arcSegment,
  END,
  FLIGHT_PATH,
  HANDSHAKES,
  isMh370EasterEgg,
  KEY_POINTS,
  NATIONALITIES,
  sampleAt,
  SEARCH_AREAS,
  START,
  TIMELINE,
  WRECK,
} from './mh370';

describe('isMh370EasterEgg', () => {
  it.each(['easter egg MH370', 'Easter Egg mh370', '  easter-egg: MH 370 ', 'easteregg mas370'])(
    'matches %j',
    (text) => expect(isMh370EasterEgg(text)).toBe(true),
  );

  it.each(['MH370', 'easter egg', 'easter egg MH3700', 'easter egg MH37', 'find easter egg MH370'])(
    'ignores %j',
    (text) => expect(isMh370EasterEgg(text)).toBe(false),
  );
});

describe('MH370 flight data', () => {
  it('has strictly increasing key point times ending at the wreck', () => {
    for (let i = 1; i < KEY_POINTS.length; i++)
      expect(KEY_POINTS[i]!.t).toBeGreaterThan(KEY_POINTS[i - 1]!.t);
    expect(KEY_POINTS.at(-1)).toMatchObject({ lat: WRECK.lat, lon: WRECK.lon, altFt: 0 });
  });

  it('puts the track on each satellite arc at its handshake time', () => {
    for (const arc of HANDSHAKES) {
      const p = sampleAt(arc.t);
      expect(Math.abs(angularDistanceDeg(arc.center, p) - arc.radiusDeg), `arc ${arc.n}`).toBeLessThan(0.1);
    }
  });

  it('accounts for all 239 people on board', () => {
    expect(NATIONALITIES.reduce((n, x) => n + x.count, 0)).toBe(239);
  });

  it('keeps timeline events within the flight', () => {
    for (const ev of TIMELINE) {
      expect(ev.t).toBeGreaterThanOrEqual(START);
      expect(ev.t).toBeLessThanOrEqual(END);
    }
  });
});

describe('sampleAt', () => {
  it('clamps to the start and end of the flight', () => {
    expect(sampleAt(START - 3_600_000)).toMatchObject({ t: START, lat: KEY_POINTS[0]!.lat, index: 0 });
    expect(sampleAt(END + 3_600_000)).toMatchObject({ t: END, lat: WRECK.lat, lon: WRECK.lon, altFt: 0 });
  });

  it('interpolates between path points', () => {
    const a = FLIGHT_PATH[10]!;
    const b = FLIGHT_PATH[11]!;
    const s = sampleAt((a.t + b.t) / 2);
    expect(s.index).toBe(10);
    expect(s.lat).toBeCloseTo((a.lat + b.lat) / 2, 6);
    expect(s.altFt).toBeCloseTo((a.altFt + b.altFt) / 2, 6);
  });
});

describe('arcSegment', () => {
  const arc7 = HANDSHAKES[6]!;

  it('returns the 7th arc between the requested latitudes', () => {
    const seg = arcSegment(arc7, -39, -33);
    expect(seg.length).toBeGreaterThan(10);
    for (const [, lat] of seg) {
      expect(lat).toBeGreaterThanOrEqual(-39);
      expect(lat).toBeLessThanOrEqual(-33);
    }
  });

  it('shifts the segment away from the satellite', () => {
    const [lon, lat] = arcSegment(arc7, -36, -35, 20)[0]!;
    const d = angularDistanceDeg(arc7.center, { lat, lon }) - arc7.radiusDeg;
    expect(d * 60).toBeCloseTo(20, 0);
  });

  it('covers every search area', () => {
    for (const s of SEARCH_AREAS)
      expect(arcSegment(arc7, s.fromLat, s.toLat).length, s.id).toBeGreaterThan(1);
  });
});
