import {
  DEFAULT_SETTINGS,
  type Aircraft,
  type AreaSubscription,
  type Settings,
} from '@flight-tracker/shared';
import { describe, expect, it } from 'vitest';
import { HttpError } from '../src/lib/http';
import { AllProvidersFailedError, ProviderManager } from '../src/providers/manager';
import type { LiveProvider } from '../src/providers/types';
import { openDatabase } from '../src/store/db';
import { QuotaLedger } from '../src/store/quota';

const area: AreaSubscription = { lat: -33.8, lon: 151.2, radiusNm: 25 };

function provider(
  id: string,
  impl: () => Promise<Aircraft[]>,
  quota?: number,
  reserve = 0,
): LiveProvider & { calls: number } {
  const p = {
    info: { id, name: id, url: `https://${id}`, attribution: id },
    minIntervalMs: 0,
    maxRadiusNm: 250,
    reserveFraction: reserve,
    calls: 0,
    dailyQuota: () => quota,
    cost: () => 1,
    isConfigured: () => true,
    fetchArea: async () => {
      p.calls++;
      return impl();
    },
  };
  return p;
}

function setup(providers: LiveProvider[], settings: Partial<Settings> = {}, forced?: string[]) {
  let t = 1_000_000;
  const clock = { now: () => t, advance: (ms: number) => (t += ms) };
  const quota = new QuotaLedger(openDatabase(':memory:'), clock.now);
  const s = { ...DEFAULT_SETTINGS, providerOrder: providers.map((p) => p.info.id), ...settings };
  const manager = new ProviderManager(providers, quota, () => s, forced, clock.now);
  return { manager, clock, quota };
}

describe('ProviderManager', () => {
  it('fails over to the next provider and backs off the failing one', async () => {
    const a = provider('a', async () => {
      throw new HttpError('boom', 500);
    });
    const b = provider('b', async () => []);
    const { manager, clock } = setup([a, b]);
    expect((await manager.fetchArea(area)).provider).toBe('b');
    expect((await manager.fetchArea(area)).provider).toBe('b');
    expect(a.calls).toBe(1);
    expect(manager.status().find((s) => s.id === 'a')?.state).toBe('down');
    clock.advance(2001);
    await manager.fetchArea(area);
    expect(a.calls).toBe(2);
  });

  it('honours Retry-After on 429 and marks a long wait as quota exhaustion', async () => {
    const a = provider(
      'a',
      async () => {
        throw new HttpError('slow down', 429, 3600);
      },
      500,
    );
    const b = provider('b', async () => []);
    const { manager, clock, quota } = setup([a, b]);
    await manager.fetchArea(area);
    expect(quota.state('a').used).toBe(500);
    clock.advance(30 * 60_000);
    await manager.fetchArea(area);
    expect(a.calls).toBe(1);
  });

  it('skips metered providers once their live budget is spent, keeping the reserve', async () => {
    const a = provider('a', async () => [], 10, 0.4);
    const b = provider('b', async () => []);
    const { manager } = setup([a, b]);
    const used = [];
    for (let i = 0; i < 8; i++) used.push((await manager.fetchArea(area)).provider);
    expect(used.filter((p) => p === 'a')).toHaveLength(6);
    expect(manager.tryConsume('a', 4)).toBe(true);
    expect(manager.tryConsume('a')).toBe(false);
  });

  it('respects the configured order, disabled providers and forced overrides', async () => {
    const a = provider('a', async () => []);
    const b = provider('b', async () => []);
    expect((await setup([a, b], { providerOrder: ['b', 'a'] }).manager.fetchArea(area)).provider).toBe('b');
    expect((await setup([a, b], { disabledProviders: ['a'] }).manager.fetchArea(area)).provider).toBe('b');
    const forced = setup([a, b], {}, ['b']).manager;
    expect(forced.status().map((s) => s.id)).toEqual(['b']);
  });

  it('throws a descriptive error when every provider fails', async () => {
    const a = provider('a', async () => {
      throw new HttpError('a down', 503);
    });
    const { manager } = setup([a]);
    await expect(manager.fetchArea(area)).rejects.toBeInstanceOf(AllProvidersFailedError);
    await expect(manager.fetchArea(area)).rejects.toThrow(/No live data source/);
  });

  it('paces metered providers across the quota window', () => {
    const a = provider('a', async () => [], 480);
    const { manager } = setup([a]);
    // 480 requests over 24 h, assuming the app is open a quarter of the day ≈ every 45 s.
    expect(manager.minDelayMs('a', area)).toBe(45_000);
    const free = provider('f', async () => []);
    expect(setup([free]).manager.minDelayMs('f', area)).toBe(0);
  });
});
