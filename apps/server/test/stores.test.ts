import { DEFAULT_SETTINGS } from '@flight-tracker/shared';
import { describe, expect, it } from 'vitest';
import { Cache } from '../src/store/cache';
import { openDatabase } from '../src/store/db';
import { LocationStore } from '../src/store/locations';
import { QUOTA_WINDOW_MS, QuotaLedger } from '../src/store/quota';
import { SettingsStore } from '../src/store/settings';

const place = (lat: number, label = `P${lat}`) => ({ label, query: label, lat, lon: 151, radiusNm: 25 });

describe('LocationStore', () => {
  it('deduplicates the same place and orders pinned, then most recent', () => {
    let t = 0;
    const store = new LocationStore(openDatabase(':memory:'), 30, () => ++t);
    const a = store.use(place(-33.1));
    store.use(place(-33.2));
    const again = store.use({ ...place(-33.10001), label: 'Renamed' });
    expect(again.id).toBe(a.id);
    expect(again.useCount).toBe(2);
    expect(again.label).toBe('Renamed');
    store.update(store.list()[1]!.id, { pinned: true });
    expect(store.list().map((l) => l.lat)).toEqual([-33.2, -33.1]);
  });

  it('trims unpinned history but keeps pinned places', () => {
    let t = 0;
    const store = new LocationStore(openDatabase(':memory:'), 3, () => ++t);
    const pinned = store.use(place(-30));
    store.update(pinned.id, { pinned: true });
    for (let i = 1; i <= 5; i++) store.use(place(-30 - i));
    expect(store.list()).toHaveLength(4);
    expect(store.list()[0]!.id).toBe(pinned.id);
    expect(store.clearRecent()).toBe(3);
    expect(store.list()).toHaveLength(1);
    expect(store.remove(pinned.id)).toBe(true);
    expect(store.remove(pinned.id)).toBe(false);
  });
});

describe('SettingsStore', () => {
  it('persists sanitised settings and notifies listeners', () => {
    const db = openDatabase(':memory:');
    const store = new SettingsStore(db);
    let notified = 0;
    store.onChange(() => notified++);
    const s = store.update({ refreshIntervalS: 1, theme: 'dark', bogus: true });
    expect(s.refreshIntervalS).toBe(2);
    expect(s.theme).toBe('dark');
    expect(new SettingsStore(db).get().theme).toBe('dark');
    expect(store.reset()).toEqual(DEFAULT_SETTINGS);
    expect(notified).toBe(2);
  });
});

describe('Cache', () => {
  it('expires entries and caches negative results', async () => {
    let t = 0;
    const db = openDatabase(':memory:');
    const cache = new Cache(db, () => t);
    let loads = 0;
    const load = () => cache.wrap('ns', 'k', 1000, async () => (++loads, null));
    expect(await load()).toBeNull();
    expect(await load()).toBeNull();
    expect(loads).toBe(1);
    t = 1001;
    await load();
    expect(loads).toBe(2);
    cache.set('ns', 'persisted', { a: 1 }, 5000);
    expect(new Cache(db, () => t).get('ns', 'persisted')).toEqual({ a: 1 });
    t = 10_000;
    expect(cache.prune()).toBe(2);
  });
});

describe('QuotaLedger', () => {
  it('counts usage within a rolling window', () => {
    let t = 0;
    const q = new QuotaLedger(openDatabase(':memory:'), () => t);
    q.add('p', 3);
    expect(q.state('p').used).toBe(3);
    t = QUOTA_WINDOW_MS;
    expect(q.state('p').used).toBe(0);
    q.exhaust('p', 500, t + 60_000);
    expect(q.state('p')).toMatchObject({ used: 500, resetsAt: t + 60_000 });
  });
});
