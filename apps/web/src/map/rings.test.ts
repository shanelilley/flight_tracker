import { describe, expect, it } from 'vitest';
import { rangeRings } from './rings';

const labels = (r: ReturnType<typeof rangeRings>) => r.map((x) => x.label);

describe('rangeRings', () => {
  it('picks round steps giving about four rings, plus the outer edge', () => {
    const rings = rangeRings(25, 'aviation');
    expect(labels(rings)).toEqual(['5 nm', '10 nm', '15 nm', '20 nm', '25 nm']);
    expect(rings.at(-1)).toMatchObject({ nm: 25, outer: true });
  });

  it('uses round kilometres in metric while keeping ring radii in nautical miles', () => {
    const rings = rangeRings(25, 'metric');
    expect(labels(rings)).toEqual(['10 km', '20 km', '30 km', '40 km', '46 km']);
    expect(rings[0]!.nm).toBeCloseTo(10 / 1.852, 6);
  });

  it('drops an inner ring that would crowd the outer edge', () => {
    expect(labels(rangeRings(10.5, 'aviation'))).toEqual(['2.5 nm', '5 nm', '7.5 nm', '10.5 nm']);
  });
});
