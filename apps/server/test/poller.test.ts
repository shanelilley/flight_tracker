import { DEFAULT_SETTINGS, type Aircraft, type ServerMessage } from '@flight-tracker/shared';
import { describe, expect, it } from 'vitest';
import { AreaPoller, PollingHub } from '../src/poller/area-poller';
import { ProviderManager } from '../src/providers/manager';
import { MockProvider } from '../src/providers/mock';
import { openDatabase } from '../src/store/db';
import { QuotaLedger } from '../src/store/quota';
import { silentLog } from './helpers';

const area = { lat: -33.8, lon: 151.2, radiusNm: 25 };

const ac = (
  hex: string,
  lat: number,
  lon: number,
  posTime: number,
  extra: Partial<Aircraft> = {},
): Aircraft => ({
  hex,
  lat,
  lon,
  posTime,
  onGround: false,
  altBaroFt: 10_000,
  source: 'adsb',
  flags: {},
  provider: 'test',
  ...extra,
});

function makePoller(now: () => number) {
  const mock = new MockProvider(now);
  const manager = new ProviderManager(
    [mock],
    new QuotaLedger(openDatabase(':memory:'), now),
    () => DEFAULT_SETTINGS,
    ['mock'],
    now,
  );
  return new AreaPoller(area, { manager, settings: () => DEFAULT_SETTINGS, log: silentLog, now });
}

describe('AreaPoller.ingest', () => {
  it('records breadcrumbs only when the aircraft has moved or time has passed', () => {
    const p = makePoller(() => 0);
    expect(p.ingest([ac('a', -33.8, 151.2, 1000)], 1000).trailPoints.a).toBeDefined();
    // ~11 m later, 1 s later: same breadcrumb.
    const r2 = p.ingest([ac('a', -33.8001, 151.2, 2000)], 2000);
    expect(r2.aircraft).toHaveLength(1);
    expect(r2.trailPoints.a).toBeUndefined();
    // ~1.1 km later: new breadcrumb.
    expect(p.ingest([ac('a', -33.81, 151.2, 12_000)], 12_000).trailPoints.a).toBeDefined();
  });

  it('keeps static identity when a later source omits it', () => {
    const p = makePoller(() => 0);
    p.ingest(
      [ac('a', -33.8, 151.2, 1000, { registration: 'VH-ABC', typeCode: 'B738', callsign: 'QFA1' })],
      1000,
    );
    const r = p.ingest([ac('a', -33.81, 151.2, 6000)], 6000);
    expect(r.aircraft[0]).toMatchObject({ registration: 'VH-ABC', typeCode: 'B738', callsign: 'QFA1' });
  });

  it('ignores out-of-order positions and unchanged reports', () => {
    const p = makePoller(() => 0);
    p.ingest([ac('a', -33.8, 151.2, 5000)], 5000);
    expect(p.ingest([ac('a', -33.9, 151.2, 4000)], 6000).aircraft).toHaveLength(0);
    expect(p.ingest([ac('a', -33.8, 151.2, 5000)], 7000).aircraft).toHaveLength(0);
  });

  it('resets the trail after an impossible jump', () => {
    const p = makePoller(() => 0);
    p.ingest([ac('a', -33.8, 151.2, 1000)], 1000);
    const r = p.ingest([ac('a', -34.5, 151.2, 6000)], 6000);
    expect(r.trailResets?.a).toHaveLength(1);
  });

  it('expires aircraft that stop reporting', () => {
    const p = makePoller(() => 0);
    p.ingest([ac('a', -33.8, 151.2, 1000), ac('b', -33.7, 151.1, 1000)], 1000);
    const r = p.ingest([ac('a', -33.81, 151.2, 70_000)], 70_000);
    expect(r.removed).toEqual(['b']);
    const snap = p.snapshot();
    expect(snap.type === 'snapshot' && snap.aircraft.map((x) => x.hex)).toEqual(['a']);
  });
});

describe('PollingHub', () => {
  it('shares one poller per area and sends a snapshot to each subscriber', async () => {
    const now = () => 1_700_000_000_000;
    const mock = new MockProvider(now);
    const manager = new ProviderManager(
      [mock],
      new QuotaLedger(openDatabase(':memory:'), now),
      () => DEFAULT_SETTINGS,
      ['mock'],
      now,
    );
    const hub = new PollingHub({
      manager,
      settings: () => DEFAULT_SETTINGS,
      log: silentLog,
      now,
      idleGraceMs: 10,
    });
    const inbox1: ServerMessage[] = [];
    const inbox2: ServerMessage[] = [];
    const p1 = hub.subscribe({ send: (m) => inbox1.push(m) }, area);
    await new Promise((r) => setTimeout(r, 20));
    const p2 = hub.subscribe({ send: (m) => inbox2.push(m) }, { ...area, lat: area.lat + 0.0001 });
    expect(p2).toBe(p1);
    const snap = inbox2.find((m) => m.type === 'snapshot');
    expect(snap && snap.type === 'snapshot' && snap.aircraft.length).toBe(24);
    expect(inbox1.some((m) => m.type === 'snapshot')).toBe(true);
    expect(hub.activeAreas).toHaveLength(1);
    hub.close();
  });
});
