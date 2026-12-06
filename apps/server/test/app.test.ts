import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { loadConfig } from '../src/config';
import type { Services } from '../src/services';
import { fakeFetch, fixture, json } from './helpers';

describe('HTTP API (mock mode)', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    const config = loadConfig({ PROVIDERS: 'mock', WEB_DIR: '/nonexistent' });
    ({ app } = await buildApp(config, { inMemory: true, logger: false }));
  });
  afterAll(() => app.close());

  it('reports health and configuration', async () => {
    const health = await app.inject('/api/health');
    expect(health.json()).toMatchObject({ status: 'ok', name: 'Flight Tracker' });
    const config = (await app.inject('/api/config')).json();
    expect(config.mock).toBe(true);
    expect(config.providers.map((p: { id: string }) => p.id)).toEqual(['mock']);
    expect(config.attributions.some((a: { label: string }) => a.label.includes('OpenStreetMap'))).toBe(true);
  });

  it('reads, sanitises and resets settings', async () => {
    const put = await app.inject({
      method: 'PUT',
      url: '/api/settings',
      payload: { refreshIntervalS: 999, theme: 'light' },
    });
    expect(put.json()).toMatchObject({ refreshIntervalS: 60, theme: 'light' });
    expect((await app.inject('/api/settings')).json().theme).toBe('light');
    expect((await app.inject({ method: 'DELETE', url: '/api/settings' })).json().theme).toBe('system');
  });

  it('manages the saved-location history', async () => {
    const created = await app.inject({
      method: 'POST',
      url: '/api/locations',
      payload: { label: 'Home', query: '1 Example St', lat: -33.8, lon: 151.2, radiusNm: 25 },
    });
    expect(created.statusCode).toBe(201);
    const { id } = created.json();
    const patched = await app.inject({
      method: 'PATCH',
      url: `/api/locations/${id}`,
      payload: { pinned: true, label: 'Home 🏠' },
    });
    expect(patched.json()).toMatchObject({ pinned: true, label: 'Home 🏠' });
    expect((await app.inject('/api/locations')).json()).toHaveLength(1);
    expect(
      (
        await app.inject({
          method: 'POST',
          url: '/api/locations',
          payload: { label: 'x', lat: 200, lon: 0, radiusNm: 5 },
        })
      ).statusCode,
    ).toBe(400);
    expect((await app.inject({ method: 'DELETE', url: `/api/locations/${id}` })).statusCode).toBe(204);
    expect(
      (await app.inject({ method: 'PATCH', url: `/api/locations/${id}`, payload: { pinned: false } }))
        .statusCode,
    ).toBe(404);
  });

  it('geocodes coordinates locally and places from the offline gazetteer', async () => {
    const coords = (await app.inject('/api/geocode?q=' + encodeURIComponent('33°52′S 151°12′E'))).json();
    expect(coords[0]).toMatchObject({ source: 'coordinates' });
    expect(coords[0].lat).toBeCloseTo(-33.8667, 3);
    expect((await app.inject('/api/geocode?q=opera')).json()[0].label).toBe('Sydney Opera House');
    expect((await app.inject('/api/geocode?q=')).statusCode).toBe(400);
  });

  it('serves synthetic details, history and airports', async () => {
    const details = (await app.inject('/api/aircraft/7c6b2d/details?callsign=QFA421')).json();
    expect(details).toMatchObject({
      registration: 'VH-VXA',
      hexCountry: 'Australia',
      route: { origin: { icao: 'YSSY' } },
    });
    const trace = (await app.inject('/api/aircraft/7c6b2d/trace')).json();
    expect(trace.points.length).toBeGreaterThan(100);
    expect((await app.inject('/api/aircraft/nothex/trace')).statusCode).toBe(400);
    const airports = (
      await app.inject('/api/airports?south=-34.1&west=151&north=-33.8&east=151.3&small=0')
    ).json();
    expect(airports.map((a: { ident: string }) => a.ident)).toContain('YSSY');
  });

  it('returns JSON 404s for unknown API routes', async () => {
    const res = await app.inject('/api/nope');
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({ error: 'Not found' });
  });
});

describe('HTTP API (live sources, stubbed network)', () => {
  let app: FastifyInstance;
  let services: Services;
  const fetch = fakeFetch([
    ['api.adsbdb.com/v0/aircraft/7c39f6', () => json(fixture('adsbdb-aircraft.json'))],
    ['api.adsbdb.com/v0/aircraft/', () => json(fixture('adsbdb-notfound.json'), 404)],
    ['hexdb.io/api/v1/aircraft/7c0000', () => json(fixture('hexdb-aircraft.json'))],
    ['hexdb.io', () => json({ status: '404', error: 'Aircraft not found' }, 404)],
    ['api.adsbdb.com/v0/callsign/QFA421', () => json(fixture('adsbdb-callsign.json'))],
    ['api.adsbdb.com/v0/callsign/', () => json({ response: 'unknown callsign' }, 404)],
    ['api.adsb.lol/api/0/routeset', () => new Response('', { status: 201 })],
    ['api.adsb.lol/1/trace/full/7c39f6', () => json(fixture('adsblol-trace.json'))],
    ['photon.komoot.io/api', () => json(fixture('photon-search.json'))],
  ]);

  beforeAll(async () => {
    const config = loadConfig({ WEB_DIR: '/nonexistent' });
    ({ app, services } = await buildApp(config, { inMemory: true, logger: false, fetch }));
  });
  afterAll(() => app.close());

  it('combines registry, photo and route data, and caches it', async () => {
    const url = '/api/aircraft/7c39f6/details?callsign=QFA421&lat=-35.3&lon=148.5';
    const d = (await app.inject(url)).json();
    expect(d).toMatchObject({
      registration: 'VH-LQG',
      owner: 'QantasLink',
      photoUrl: expect.stringContaining('airport-data.com'),
      route: { callsignIata: 'QF421', confidence: 'plausible' },
      sources: ['adsbdb'],
    });
    const before = fetch.calls.length;
    await app.inject(url);
    expect(fetch.calls.length).toBe(before);
  });

  it('falls back to hexdb and tolerates unknown routes', async () => {
    const d = (await app.inject('/api/aircraft/7c0000/details?callsign=ZZZ999&lat=-33&lon=151')).json();
    expect(d).toMatchObject({ registration: 'VH-LQG', sources: ['hexdb'] });
    expect(d.route).toBeUndefined();
    expect(fetch.calls.some((c) => c.url.includes('routeset'))).toBe(true);
  });

  it('fetches history and counts it against the adsb.lol quota', async () => {
    const trace = (await app.inject('/api/aircraft/7c39f6/trace')).json();
    expect(trace.source).toBe('adsblol');
    expect(trace.points.length).toBeGreaterThan(10);
    expect(services.manager.status().find((p) => p.id === 'adsblol')?.quotaUsed).toBe(1);
  });

  it('proxies Photon searches', async () => {
    const res = (await app.inject('/api/geocode?q=sydney%20opera%20house')).json();
    expect(res[0]).toMatchObject({ label: 'Sydney Opera House', source: 'photon' });
  });
});
