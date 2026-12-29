import { describe, expect, it } from 'vitest';
import { DISASTERS } from './curated';
import { matchDisaster } from './search';
import { eventIndexAt, phaseAt, sampleAt } from './sample';

describe('curated disasters', () => {
  it('has unique ids and flight numbers', () => {
    const ids = new Set(DISASTERS.map((d) => d.id));
    expect(ids.size).toBe(DISASTERS.length);
    const flights = new Set(DISASTERS.map((d) => d.flight));
    expect(flights.size).toBe(DISASTERS.length);
  });

  it.each(DISASTERS.map((d) => [d.id, d] as const))('%s has a coherent story', (_id, d) => {
    expect(d.summary.length).toBeGreaterThan(40);
    expect(d.findings.length).toBeGreaterThan(0);
    expect(d.aftermath.length).toBeGreaterThan(0);
    expect(d.sources.length).toBeGreaterThan(0);
    expect(d.nationalities.length).toBeGreaterThan(0);
    expect(d.fatalities).toBeGreaterThan(0);
    // Fatalities may include ground deaths (e.g. AI171), so compare against on-board deaths.
    expect(d.occupants).toBeGreaterThan(0);
    expect(d.occupants).toBeGreaterThanOrEqual(d.fatalities - (d.groundFatalities ?? 0));
  });

  it.each(DISASTERS.map((d) => [d.id, d] as const))('%s path is time-ordered and non-empty', (_id, d) => {
    expect(d.path.length).toBeGreaterThan(1);
    for (let i = 1; i < d.path.length; i++) {
      expect(d.path[i]!.t).toBeGreaterThanOrEqual(d.path[i - 1]!.t);
      expect(Math.abs(d.path[i]!.lat)).toBeLessThanOrEqual(90);
      expect(Math.abs(d.path[i]!.lon)).toBeLessThanOrEqual(180);
      expect(d.path[i]!.altFt).toBeGreaterThanOrEqual(0);
    }
  });

  it.each(DISASTERS.map((d) => [d.id, d] as const))('%s timeline and narration are time-ordered', (_id, d) => {
    // Timeline and narration may extend past the flight (aftermath events); they must be ordered.
    for (let i = 1; i < d.timeline.length; i++) {
      expect(d.timeline[i]!.t).toBeGreaterThanOrEqual(d.timeline[i - 1]!.t);
      expect(d.timeline[i]!.title.length).toBeGreaterThan(0);
    }
    for (let i = 1; i < d.narration.length; i++) {
      expect(d.narration[i]!.t).toBeGreaterThanOrEqual(d.narration[i - 1]!.t);
      expect(d.narration[i]!.text.length).toBeGreaterThan(0);
    }
    // The flight itself must be covered by the timeline.
    expect(d.timeline[0]!.t).toBeLessThanOrEqual(d.path[0]!.t);
  });
});

describe('matchDisaster', () => {
  it('matches canonical flight numbers and aliases', () => {
    for (const d of DISASTERS) {
      expect(matchDisaster(d.flight)?.id).toBe(d.id);
      for (const alias of d.aliases) expect(matchDisaster(alias)?.id).toBe(d.id);
    }
  });

  it('is forgiving about case and spacing', () => {
    expect(matchDisaster('  et302 ')?.id).toBe('et302');
    expect(matchDisaster('ETHIOPIAN 302')?.id).toBe('et302');
  });

  it('ignores ordinary searches', () => {
    expect(matchDisaster('london')).toBeUndefined();
    expect(matchDisaster('')).toBeUndefined();
  });
});

describe('sampleAt', () => {
  const d = DISASTERS[0]!;
  const start = d.path[0]!.t;
  const end = d.path[d.path.length - 1]!.t;

  it('clamps to the path bounds', () => {
    const first = sampleAt(d, start - 10_000);
    expect(first.lat).toBe(d.path[0]!.lat);
    expect(first.lon).toBe(d.path[0]!.lon);
    const last = sampleAt(d, end + 10_000);
    expect(last.lat).toBe(d.path[d.path.length - 1]!.lat);
  });

  it('interpolates between waypoints', () => {
    const a = d.path[0]!;
    const b = d.path[1]!;
    const mid = sampleAt(d, (a.t + b.t) / 2);
    expect(mid.lat).toBeCloseTo((a.lat + b.lat) / 2, 4);
    expect(mid.lon).toBeCloseTo((a.lon + b.lon) / 2, 4);
    expect(mid.altFt).toBeCloseTo((a.altFt + b.altFt) / 2, 4);
  });

  it('reports event and phase indices within range', () => {
    expect(eventIndexAt(d, start)).toBeGreaterThanOrEqual(-1);
    expect(eventIndexAt(d, end)).toBeLessThan(d.timeline.length);
    expect(phaseAt(d, start).length).toBeGreaterThan(0);
    expect(phaseAt(d, end).length).toBeGreaterThan(0);
  });
});