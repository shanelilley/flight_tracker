import { distanceM, nmToM } from '@flight-tracker/shared';
import { describe, expect, it } from 'vitest';
import { MockProvider } from '../src/providers/mock';

const area = { lat: -33.8, lon: 151.2, radiusNm: 25 };
const now = () => 1_750_000_000_000;

describe('MockProvider filler traffic', () => {
  it('grows the fleet to the requested size with unique, in-area aircraft', async () => {
    const fleet = await new MockProvider(now, 250).fetchArea(area);
    expect(fleet).toHaveLength(250);
    expect(new Set(fleet.map((a) => a.hex)).size).toBe(250);
    for (const a of fleet) expect(distanceM(area, a)).toBeLessThanOrEqual(nmToM(area.radiusNm) * 1.01);
  });

  it('is deterministic and serves details and traces for filler aircraft', async () => {
    const [a, b] = await Promise.all([
      new MockProvider(now, 60).fetchArea(area),
      new MockProvider(now, 60).fetchArea(area),
    ]);
    expect(a).toEqual(b);
    const filler = new MockProvider(now, 60);
    await filler.fetchArea(area);
    const hex = a.at(-1)!.hex;
    expect(filler.details(hex)?.registration).toMatch(/^VH-S\d{3}$/);
    expect(filler.trace(hex, 5).length).toBeGreaterThan(10);
  });

  it('keeps the built-in fleet when no larger size is requested', async () => {
    expect(await new MockProvider(now, 5).fetchArea(area)).toHaveLength(
      (await new MockProvider(now).fetchArea(area)).length,
    );
  });
});
