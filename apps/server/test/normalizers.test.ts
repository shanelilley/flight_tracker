import { describe, expect, it } from 'vitest';
import {
  parseAdsbdbAircraft,
  parseAdsbdbCallsign,
  parseHexdbAircraft,
  parseRouteset,
  routeConfidence,
} from '../src/enrich/details';
import { parseReadsbTrace } from '../src/enrich/trace';
import { normalizePhoton, photonLabel } from '../src/geocode/geocoder';
import { normalizeOpenSky, openSkyCost, type OpenSkyResponse } from '../src/providers/opensky';
import { normalizeReadsb, normalizeReadsbResponse, type ReadsbResponse } from '../src/providers/readsb';
import { fixture } from './helpers';

describe('readsb normaliser', () => {
  it('normalises the real adsb.fi and adsb.lol responses', () => {
    for (const [file, provider] of [
      ['adsbfi-area.json', 'adsbfi'],
      ['adsblol-area.json', 'adsblol'],
    ] as const) {
      const body = fixture<ReadsbResponse>(file);
      const list = normalizeReadsbResponse(body, provider, 0);
      expect(list).toHaveLength(body.ac!.length);
      for (const a of list) {
        expect(a.hex).toMatch(/^~?[0-9a-f]{6}$/);
        expect(Number.isFinite(a.lat) && Number.isFinite(a.lon)).toBe(true);
        expect(a.provider).toBe(provider);
        expect(a.posTime).toBeLessThanOrEqual(body.now!);
      }
    }
  });

  it('maps every field of an airborne aircraft', () => {
    const body = fixture<ReadsbResponse>('adsbfi-area.json');
    const a = normalizeReadsbResponse(body, 'adsbfi', 0).find((x) => x.hex === '7c39f6')!;
    expect(a).toMatchObject({
      callsign: 'QLK12D',
      registration: 'VH-LQG',
      typeCode: 'DH8D',
      year: 2011,
      altBaroFt: 7050,
      altGeomFt: 7550,
      onGround: false,
      gsKt: 280.6,
      trackDeg: 75.77,
      baroRateFpm: -1536,
      squawk: '4323',
      navAltitudeMcpFt: 6016,
      source: 'adsb',
      category: 'A2',
    });
  });

  it('treats "ground" altitude as on-ground and hides PIA registrations', () => {
    const a = normalizeReadsb(
      { hex: 'ABC123', lat: 1, lon: 2, alt_baro: 'ground', r: 'N123', dbFlags: 4 | 1, seen_pos: 2 },
      10_000,
      'x',
    )!;
    expect(a.onGround).toBe(true);
    expect(a.altBaroFt).toBeUndefined();
    expect(a.registration).toBeUndefined();
    expect(a.flags).toEqual({ military: true, interesting: undefined, pia: true, ladd: undefined });
    expect(a.posTime).toBe(8000);
  });

  it('falls back to lastPosition and rejects positions older than a minute', () => {
    expect(
      normalizeReadsb({ hex: 'abc123', lastPosition: { lat: 1, lon: 2, seen_pos: 20 } }, 100_000, 'x')
        ?.posTime,
    ).toBe(80_000);
    expect(
      normalizeReadsb({ hex: 'abc123', lastPosition: { lat: 1, lon: 2, seen_pos: 300 } }, 100_000, 'x'),
    ).toBeNull();
    expect(normalizeReadsb({ hex: 'abc123' }, 0, 'x')).toBeNull();
  });
});

describe('OpenSky normaliser', () => {
  it('converts SI units and keeps the reported country', () => {
    const body = fixture<OpenSkyResponse>('opensky-area.json');
    const list = body.states!.map((s) => normalizeOpenSky(s)).filter((a) => a !== null);
    expect(list).toHaveLength(body.states!.length);
    const heli = list.find((a) => a.hex === '7c617c')!;
    expect(heli.callsign).toBe('RSCU206');
    expect(heli.originCountry).toBe('Australia');
    expect(heli.altBaroFt).toBe(700);
    expect(heli.gsKt).toBeCloseTo(77.8, 1);
    expect(heli.posTime).toBe(1796542856000);
  });

  it('charges credits by bounding-box area', () => {
    expect([openSkyCost(10), openSkyCost(50), openSkyCost(300), openSkyCost(1000)]).toEqual([1, 2, 3, 4]);
  });
});

describe('enrichment parsers', () => {
  it('parses adsbdb aircraft and builds photo credits', () => {
    const info = parseAdsbdbAircraft(fixture('adsbdb-aircraft.json'))!;
    expect(info).toMatchObject({
      registration: 'VH-LQG',
      typeCode: 'DH8D',
      manufacturer: 'Bombardier',
      owner: 'QantasLink',
      ownerCountryIso: 'AU',
      photoCredit: 'airport-data.com',
      photoLink: 'https://www.airport-data.com/aircraft/VH-LQG.html',
    });
    expect(parseAdsbdbAircraft(fixture('adsbdb-notfound.json'))).toBeNull();
  });

  it('parses hexdb as a fallback', () => {
    expect(parseHexdbAircraft(fixture('hexdb-aircraft.json'))).toMatchObject({
      registration: 'VH-LQG',
      typeCode: 'DH8D',
      source: 'hexdb',
    });
    expect(parseHexdbAircraft({ status: '404' } as never)).toBeNull();
  });

  it('parses adsbdb routes', () => {
    const r = parseAdsbdbCallsign(fixture('adsbdb-callsign.json'))!;
    expect(r.callsign).toBe('QFA421');
    expect(r.callsignIata).toBe('QF421');
    expect(r.airline?.name).toBe('Qantas');
    expect(r.origin).toMatchObject({ icao: 'YSSY', iata: 'SYD', lat: -33.9461 });
    expect(r.destination?.icao).toBe('YMML');
  });

  it('rates route plausibility from the aircraft position', () => {
    const r = parseAdsbdbCallsign(fixture('adsbdb-callsign.json'))!;
    expect(routeConfidence(r, { lat: -35.3, lon: 148.5 })).toBe('plausible');
    expect(routeConfidence(r, { lat: -27.4, lon: 153.0 })).toBe('suspect');
    expect(routeConfidence(r)).toBe('unknown');
  });

  it('picks the active leg of a multi-stop adsb.lol routeset', () => {
    const body = [
      {
        callsign: 'QFA1',
        _airports: [
          { icao: 'YSSY', lat: -33.95, lon: 151.18 },
          { icao: 'WSSS', lat: 1.36, lon: 103.99 },
          { icao: 'EGLL', lat: 51.47, lon: -0.45 },
        ],
      },
    ];
    expect(parseRouteset(body, 'QFA1', { lat: 30, lon: 60 })).toMatchObject({
      origin: { icao: 'WSSS' },
      destination: { icao: 'EGLL' },
    });
    expect(parseRouteset(body, 'QFA1', { lat: -20, lon: 130 })?.origin?.icao).toBe('YSSY');
    expect(parseRouteset('', 'QFA1')).toBeNull();
    expect(parseRouteset([], 'QFA1')).toBeNull();
  });

  it('parses and thins adsb.lol traces while preserving leg boundaries', () => {
    const raw = fixture<{ trace: unknown[] }>('adsblol-trace.json');
    const trace = parseReadsbTrace(fixture('adsblol-trace.json'), '7c39f6', 123);
    expect(trace.points.length).toBeGreaterThan(10);
    expect(trace.points.length).toBeLessThanOrEqual(raw.trace.length);
    expect(trace.points.filter((p) => p.newLeg)).toHaveLength(1);
    for (let i = 1; i < trace.points.length; i++)
      expect(trace.points[i]!.t).toBeGreaterThan(trace.points[i - 1]!.t);
    expect(trace.fetchedAt).toBe(123);
  });

  it('starts a new leg after a long gap', () => {
    const trace = parseReadsbTrace(
      {
        timestamp: 1000,
        trace: [
          [0, 1, 1, 1000, 100, 90, 0, 0],
          [3600, 2, 2, 'ground', 0, 90, 0, 0],
        ],
      },
      'abc123',
      0,
    );
    expect(trace.points[1]).toMatchObject({ newLeg: true, altFt: 0 });
  });
});

describe('Photon geocoding', () => {
  it('builds readable labels', () => {
    const results = normalizePhoton(fixture('photon-search.json'));
    expect(results[0]).toMatchObject({ label: 'Sydney Opera House', source: 'photon' });
    expect(results[0]!.detail).toContain('New South Wales');
    expect(results[0]!.lat).toBeCloseTo(-33.857, 2);
    expect(photonLabel({ housenumber: '10', street: 'Downing Street', city: 'London' })).toEqual({
      label: '10 Downing Street',
      detail: 'London',
    });
  });
});
