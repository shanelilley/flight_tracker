import {
  destinationPoint,
  normalizeDeg,
  nmToM,
  type Aircraft,
  type AircraftDetails,
  type AreaSubscription,
  type FlightRoute,
  type LatLon,
  type TracePoint,
} from '@flight-tracker/shared';
import type { LiveProvider } from './types';

interface MockTemplate {
  hex: string;
  callsign: string;
  reg: string;
  type: string;
  desc: string;
  operator: string;
  year: number;
  category: string;
  speedKt: number;
  altFt: number;
  /** Climb (+) or descent (−) while crossing the area. */
  vrateFpm?: number;
  track: number;
  /** Cross-track offset of the straight path from the centre, as a fraction of the radius. */
  offset: number;
  phase: number;
  squawk: string;
  orbit?: { bearing: number; distFrac: number; radiusM: number };
  flags?: Aircraft['flags'];
  route?: [string, string];
}

// prettier-ignore
const T: MockTemplate[] = [
  { hex: '7c6b2d', callsign: 'QFA421', reg: 'VH-VXA', type: 'B738', desc: 'BOEING 737-800', operator: 'QANTAS AIRWAYS', year: 2002, category: 'A3', speedKt: 420, altFt: 18000, vrateFpm: 1800, track: 228, offset: 0.12, phase: 0.1, squawk: '3341', route: ['YSSY', 'YMML'] },
  { hex: '7c4775', callsign: 'JST518', reg: 'VH-VFJ', type: 'A320', desc: 'AIRBUS A-320', operator: 'JETSTAR AIRWAYS', year: 2014, category: 'A3', speedKt: 290, altFt: 7000, vrateFpm: -1100, track: 345, offset: -0.25, phase: 0.55, squawk: '4122', route: ['YBBN', 'YSSY'] },
  { hex: '7c1b2f', callsign: 'VOZ821', reg: 'VH-YIR', type: 'B38M', desc: 'BOEING 737 MAX 8', operator: 'VIRGIN AUSTRALIA', year: 2021, category: 'A3', speedKt: 455, altFt: 34000, track: 32, offset: 0.4, phase: 0.3, squawk: '3017', route: ['YMML', 'YBBN'] },
  { hex: '896180', callsign: 'UAE413', reg: 'A6-EOE', type: 'A388', desc: 'AIRBUS A-380-800', operator: 'EMIRATES', year: 2014, category: 'A5', speedKt: 260, altFt: 5200, vrateFpm: -900, track: 160, offset: -0.05, phase: 0.72, squawk: '2214', route: ['OMDB', 'YSSY'] },
  { hex: '7c7a4c', callsign: 'QFA1', reg: 'VH-ZNJ', type: 'B789', desc: 'BOEING 787-9 Dreamliner', operator: 'QANTAS AIRWAYS', year: 2019, category: 'A5', speedKt: 480, altFt: 37000, track: 290, offset: 0.65, phase: 0.05, squawk: '3301', route: ['YSSY', 'EGLL'] },
  { hex: '76cdb3', callsign: 'SIA221', reg: '9V-SWL', type: 'B77W', desc: 'BOEING 777-300ER', operator: 'SINGAPORE AIRLINES', year: 2012, category: 'A5', speedKt: 470, altFt: 39000, track: 300, offset: -0.6, phase: 0.42, squawk: '6621', route: ['YSSY', 'WSSS'] },
  { hex: '7c39f6', callsign: 'QLK12D', reg: 'VH-LQG', type: 'DH8D', desc: 'DE HAVILLAND DHC-8-400 Dash 8', operator: 'SUNSTATE AIRLINES (QLD) PTY. LIMITED', year: 2011, category: 'A2', speedKt: 250, altFt: 9000, vrateFpm: -800, track: 75, offset: 0.3, phase: 0.85, squawk: '4323', route: ['YSCB', 'YSSY'] },
  { hex: '7c5304', callsign: 'RXA6416', reg: 'VH-ZRJ', type: 'SF34', desc: 'SAAB 340', operator: 'REGIONAL EXPRESS', year: 1995, category: 'A2', speedKt: 230, altFt: 11000, track: 255, offset: -0.42, phase: 0.2, squawk: '4307', route: ['YSSY', 'YWGT'] },
  { hex: '7c6ae9', callsign: 'LR208', reg: 'VH-VEJ', type: 'C441', desc: 'CESSNA 441 Conquest', operator: 'VEE H AVIATION PTY LTD.', year: 1998, category: 'A2', speedKt: 245, altFt: 14000, track: 220, offset: 0.55, phase: 0.65, squawk: '1113' },
  { hex: '7c8124', callsign: 'VH-PFN', reg: 'VH-PFN', type: 'GLF6', desc: 'GULFSTREAM G650', operator: 'PRIVATE', year: 2018, category: 'A2', speedKt: 310, altFt: 12000, vrateFpm: 2200, track: 12, offset: -0.18, phase: 0.92, squawk: '3622' },
  { hex: '7c3b43', callsign: 'VH-YSD', reg: 'VH-YSD', type: 'DA40', desc: 'DIAMOND DA-40 Club Star', operator: 'SYDNEY FLIGHT COLLEGE', year: 2009, category: 'A1', speedKt: 115, altFt: 2500, track: 110, offset: 0.08, phase: 0.33, squawk: '1200' },
  { hex: '7c2c9a', callsign: 'VH-SKP', reg: 'VH-SKP', type: 'C172', desc: 'CESSNA 172 Skyhawk', operator: 'BANKSTOWN AERO CLUB', year: 1979, category: 'A1', speedKt: 98, altFt: 1500, track: 200, offset: -0.32, phase: 0.6, squawk: '1200' },
  { hex: '7c617c', callsign: 'RSCU206', reg: 'VH-SYJ', type: 'A139', desc: 'AGUSTA AW-139', operator: 'TOLL AVIATION', year: 2016, category: 'A7', speedKt: 120, altFt: 1200, track: 0, offset: 0, phase: 0.1, squawk: '3000', orbit: { bearing: 40, distFrac: 0.18, radiusM: 2600 } },
  { hex: '7c4cf8', callsign: 'POL31', reg: 'VH-PHW', type: 'B429', desc: 'BELL 429 GlobalRanger', operator: 'NSW POLICE FORCE', year: 2015, category: 'A7', speedKt: 85, altFt: 900, track: 0, offset: 0, phase: 0.45, squawk: '3000', flags: { ladd: true }, orbit: { bearing: 200, distFrac: 0.1, radiusM: 1400 } },
  { hex: '7c8a01', callsign: 'NWS1', reg: 'VH-NWS', type: 'AS50', desc: 'EUROCOPTER AS-350 Ecureuil', operator: 'NINE NETWORK AUSTRALIA', year: 2008, category: 'A7', speedKt: 70, altFt: 1500, track: 0, offset: 0, phase: 0.8, squawk: '3000', orbit: { bearing: 315, distFrac: 0.05, radiusM: 900 } },
  { hex: '7c4209', callsign: 'CFH4', reg: 'VH-NSV', type: 'EC35', desc: 'EUROCOPTER EC-135', operator: 'CARE FLIGHT', year: 2012, category: 'A7', speedKt: 135, altFt: 1800, track: 150, offset: 0.22, phase: 0.15, squawk: '3000' },
  { hex: '7cf7a1', callsign: 'ASY377', reg: 'A39-002', type: 'C17', desc: 'BOEING C-17A Globemaster III', operator: 'ROYAL AUSTRALIAN AIR FORCE', year: 2007, category: 'A5', speedKt: 330, altFt: 16000, vrateFpm: 1400, track: 62, offset: -0.7, phase: 0.5, squawk: '4471', flags: { military: true } },
  { hex: 'a82332', callsign: 'CLX7341', reg: 'LX-VCF', type: 'B748', desc: 'BOEING 747-8F', operator: 'CARGOLUX', year: 2012, category: 'A5', speedKt: 300, altFt: 8000, vrateFpm: -1300, track: 175, offset: 0.48, phase: 0.27, squawk: '2245', route: ['RCTP', 'YSSY'] },
  { hex: '7c6c55', callsign: 'QFA457', reg: 'VH-XZB', type: 'B738', desc: 'BOEING 737-800', operator: 'QANTAS AIRWAYS', year: 2016, category: 'A3', speedKt: 440, altFt: 26000, vrateFpm: 1500, track: 205, offset: 0.78, phase: 0.75, squawk: '3356', route: ['YSSY', 'YMML'] },
  { hex: '7c1a8e', callsign: 'VOZ923', reg: 'VH-YFH', type: 'B738', desc: 'BOEING 737-800', operator: 'VIRGIN AUSTRALIA', year: 2011, category: 'A3', speedKt: 280, altFt: 6000, vrateFpm: -1200, track: 18, offset: -0.12, phase: 0.05, squawk: '3045', route: ['YMML', 'YSSY'] },
  { hex: '7c0d14', callsign: 'FD3', reg: 'VH-FDR', type: 'B350', desc: 'BEECH 350 King Air', operator: 'ROYAL FLYING DOCTOR SERVICE', year: 2017, category: 'A2', speedKt: 270, altFt: 21000, track: 320, offset: 0.9, phase: 0.6, squawk: '4410', flags: { interesting: true } },
  { hex: '7c5a6f', callsign: 'VH-GLD', reg: 'VH-GLD', type: 'GLID', desc: 'SCHEMPP-HIRTH DISCUS', operator: 'SPORTAVIA SOARING', year: 2001, category: 'B1', speedKt: 55, altFt: 3800, track: 0, offset: 0, phase: 0.33, squawk: '1200', orbit: { bearing: 260, distFrac: 0.55, radiusM: 700 } },
  { hex: '7c2f11', callsign: 'TGW705', reg: 'VH-XUD', type: 'E190', desc: 'EMBRAER ERJ-190', operator: 'ALLIANCE AIRLINES', year: 2010, category: 'A3', speedKt: 400, altFt: 24000, vrateFpm: -1600, track: 140, offset: -0.85, phase: 0.88, squawk: '3711', route: ['YBBN', 'YSCB'] },
  { hex: '7c3e55', callsign: 'VH-ZZT', reg: 'VH-ZZT', type: 'R44', desc: 'ROBINSON R-44 Raven', operator: 'SYDNEY HELICOPTERS', year: 2019, category: 'A7', speedKt: 95, altFt: 1100, track: 95, offset: -0.06, phase: 0.4, squawk: '1200' },
];

// prettier-ignore
const AIRPORTS: Record<string, FlightRoute['origin']> = {
  YSSY: { icao: 'YSSY', iata: 'SYD', name: 'Sydney Kingsford Smith International Airport', municipality: 'Sydney', countryIso: 'AU', countryName: 'Australia', lat: -33.9461, lon: 151.177 },
  YMML: { icao: 'YMML', iata: 'MEL', name: 'Melbourne International Airport', municipality: 'Melbourne', countryIso: 'AU', countryName: 'Australia', lat: -37.6733, lon: 144.843 },
  YBBN: { icao: 'YBBN', iata: 'BNE', name: 'Brisbane International Airport', municipality: 'Brisbane', countryIso: 'AU', countryName: 'Australia', lat: -27.3842, lon: 153.117 },
  YSCB: { icao: 'YSCB', iata: 'CBR', name: 'Canberra International Airport', municipality: 'Canberra', countryIso: 'AU', countryName: 'Australia', lat: -35.3069, lon: 149.195 },
  YWGT: { icao: 'YWGT', iata: 'WGT', name: 'Wangaratta Airport', municipality: 'Wangaratta', countryIso: 'AU', countryName: 'Australia', lat: -36.4158, lon: 146.307 },
  OMDB: { icao: 'OMDB', iata: 'DXB', name: 'Dubai International Airport', municipality: 'Dubai', countryIso: 'AE', countryName: 'United Arab Emirates', lat: 25.2528, lon: 55.3644 },
  EGLL: { icao: 'EGLL', iata: 'LHR', name: 'London Heathrow Airport', municipality: 'London', countryIso: 'GB', countryName: 'United Kingdom', lat: 51.4706, lon: -0.461941 },
  WSSS: { icao: 'WSSS', iata: 'SIN', name: 'Singapore Changi Airport', municipality: 'Singapore', countryIso: 'SG', countryName: 'Singapore', lat: 1.35019, lon: 103.994 },
  RCTP: { icao: 'RCTP', iata: 'TPE', name: 'Taiwan Taoyuan International Airport', municipality: 'Taipei', countryIso: 'TW', countryName: 'Taiwan', lat: 25.0777, lon: 121.233 },
};

// prettier-ignore
const AIRLINES: Record<string, NonNullable<FlightRoute['airline']>> = {
  QFA: { name: 'Qantas', icao: 'QFA', iata: 'QF', country: 'Australia', countryIso: 'AU', callsign: 'QANTAS' },
  JST: { name: 'Jetstar Airways', icao: 'JST', iata: 'JQ', country: 'Australia', countryIso: 'AU', callsign: 'JETSTAR' },
  VOZ: { name: 'Virgin Australia', icao: 'VOZ', iata: 'VA', country: 'Australia', countryIso: 'AU', callsign: 'VELOCITY' },
  UAE: { name: 'Emirates', icao: 'UAE', iata: 'EK', country: 'United Arab Emirates', countryIso: 'AE', callsign: 'EMIRATES' },
  SIA: { name: 'Singapore Airlines', icao: 'SIA', iata: 'SQ', country: 'Singapore', countryIso: 'SG', callsign: 'SINGAPORE' },
  QLK: { name: 'QantasLink', icao: 'QLK', iata: 'QF', country: 'Australia', countryIso: 'AU', callsign: 'QLINK' },
  RXA: { name: 'Regional Express', icao: 'RXA', iata: 'ZL', country: 'Australia', countryIso: 'AU', callsign: 'REX' },
  CLX: { name: 'Cargolux', icao: 'CLX', iata: 'CV', country: 'Luxembourg', countryIso: 'LU', callsign: 'CARGOLUX' },
  TGW: { name: 'Alliance Airlines', icao: 'TGW', iata: 'QQ', country: 'Australia', countryIso: 'AU', callsign: 'TIGER' },
};

interface MockState extends LatLon {
  trackDeg: number;
  altFt: number;
  vrateFpm: number;
  trackRateDps: number;
  /** Increments each time the aircraft wraps around the area (a new "flight leg"). */
  lap: number;
}

function stateAt(t: MockTemplate, area: AreaSubscription, tS: number): MockState {
  const R = nmToM(area.radiusNm);
  const v = t.speedKt * (1852 / 3600);
  if (t.orbit) {
    const center = destinationPoint(area, t.orbit.bearing, t.orbit.distFrac * R);
    const r = Math.min(t.orbit.radiusM, R * 0.3);
    const angRate = (v / r) * (180 / Math.PI);
    const ang = normalizeDeg(t.phase * 360 + tS * angRate);
    const p = destinationPoint(center, ang, r);
    return {
      ...p,
      trackDeg: normalizeDeg(ang + 90),
      altFt: t.altFt,
      vrateFpm: 0,
      trackRateDps: angRate,
      lap: 0,
    };
  }
  const offset = Math.max(-0.95, Math.min(0.95, t.offset));
  const half = R * Math.sqrt(1 - offset * offset);
  const L = 2 * half;
  const travelled = t.phase * L + tS * v;
  const lap = Math.floor(travelled / L);
  const along = travelled - lap * L - half;
  const p0 = destinationPoint(area, t.track + 90, offset * R);
  const p = destinationPoint(p0, t.track, along);
  const vrate = t.vrateFpm ?? 0;
  const altFt = Math.max(800, t.altFt + (vrate * (along / v)) / 60);
  return { ...p, trackDeg: t.track, altFt, vrateFpm: altFt <= 800 ? 0 : vrate, trackRateDps: 0, lap };
}

function toAircraft(t: MockTemplate, s: MockState, nowMs: number): Aircraft {
  const alt = Math.round(s.altFt / 25) * 25;
  return {
    hex: t.hex,
    callsign: t.callsign,
    registration: t.reg,
    typeCode: t.type,
    typeDesc: t.desc,
    operator: t.operator,
    year: t.year,
    category: t.category,
    lat: s.lat,
    lon: s.lon,
    altBaroFt: alt,
    altGeomFt: alt + 375,
    onGround: false,
    gsKt: t.speedKt,
    iasKt: Math.round(t.speedKt * (1 - Math.min(0.4, s.altFt / 80000))),
    mach: t.speedKt > 200 ? Math.round((t.speedKt / 661) * 1000) / 1000 : undefined,
    trackDeg: s.trackDeg,
    trackRateDps: s.trackRateDps || undefined,
    trueHeadingDeg: s.trackDeg,
    baroRateFpm: s.vrateFpm,
    squawk: t.squawk,
    emergency: 'none',
    navAltitudeMcpFt: t.vrateFpm ? Math.round((t.altFt + Math.sign(t.vrateFpm) * 6000) / 1000) * 1000 : alt,
    navQnhHpa: 1013.2,
    navModes: t.category === 'A1' || t.category === 'A7' ? undefined : ['autopilot', 'althold', 'tcas'],
    windDirDeg: 250,
    windKt: Math.round(10 + s.altFt / 1000),
    oatC: Math.round(15 - s.altFt / 500),
    source: 'adsb',
    posTime: nowMs,
    seenS: 0.4,
    rssi: -18,
    messages: 12_000,
    flags: { ...t.flags },
    provider: 'mock',
  };
}

// prettier-ignore
const FILLER_TYPES: Array<[type: string, desc: string, category: string, speedKt: number, altFt: number]> = [
  ['B738', 'BOEING 737-800', 'A3', 440, 24000],
  ['A320', 'AIRBUS A-320', 'A3', 430, 21000],
  ['E190', 'EMBRAER ERJ-190', 'A3', 400, 16000],
  ['A359', 'AIRBUS A-350-900', 'A5', 480, 38000],
  ['DH8D', 'DE HAVILLAND DHC-8-400 Dash 8', 'A2', 270, 12000],
  ['PC12', 'PILATUS PC-12', 'A1', 250, 9000],
  ['C172', 'CESSNA 172 Skyhawk', 'A1', 105, 2500],
  ['EC35', 'EUROCOPTER EC-135', 'A7', 125, 1400],
];

/** Small seeded PRNG (mulberry32) so filler traffic is identical on every run. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function fillerTemplate(i: number): MockTemplate {
  const r = seeded(i + 1);
  const [type, desc, category, speedKt, altFt] = FILLER_TYPES[Math.floor(r() * FILLER_TYPES.length)]!;
  const heli = category === 'A7';
  const id = String(i + 1).padStart(3, '0');
  return {
    hex: (0xc10000 + i).toString(16),
    callsign: heli ? `HEL${id}` : `SIM${id}`,
    reg: `VH-S${id}`,
    type,
    desc,
    operator: 'SIMULATED TRAFFIC',
    year: 2000 + Math.floor(r() * 24),
    category,
    speedKt: Math.round(speedKt * (0.85 + r() * 0.3)),
    altFt: Math.round((altFt * (0.5 + r())) / 100) * 100,
    vrateFpm: r() < 0.4 ? Math.round((r() - 0.5) * 3000) : undefined,
    track: Math.floor(r() * 360),
    offset: (r() - 0.5) * 1.8,
    phase: r(),
    squawk: String(1000 + Math.floor(r() * 6000)),
    orbit: heli
      ? { bearing: Math.floor(r() * 360), distFrac: r() * 0.8, radiusM: 600 + r() * 2000 }
      : undefined,
  };
}

/** Deterministic synthetic traffic for demos, development and end-to-end tests (no network). */
export class MockProvider implements LiveProvider {
  readonly info = {
    id: 'mock',
    name: 'Simulated traffic',
    url: 'https://github.com/slilley_inta/flight_tracker',
    attribution: 'Simulated traffic',
  };
  readonly minIntervalMs = 0;
  readonly maxRadiusNm = 250;
  readonly reserveFraction = 0;
  private lastArea: AreaSubscription = { lat: -33.8688, lon: 151.2093, radiusNm: 25 };
  private readonly templates: MockTemplate[];

  /** `count` above the built-in fleet adds seeded filler traffic, e.g. for load testing. */
  constructor(
    private readonly now: () => number = Date.now,
    count = T.length,
  ) {
    this.templates = [
      ...T,
      ...Array.from({ length: Math.max(0, count - T.length) }, (_, i) => fillerTemplate(i)),
    ];
  }

  dailyQuota(): number | undefined {
    return undefined;
  }

  cost(): number {
    return 1;
  }

  isConfigured(): boolean {
    return true;
  }

  async fetchArea(area: AreaSubscription): Promise<Aircraft[]> {
    this.lastArea = area;
    const nowMs = this.now();
    return this.templates.map((t) => toAircraft(t, stateAt(t, area, nowMs / 1000), nowMs));
  }

  trace(hex: string, minutes = 20): TracePoint[] {
    const t = this.templates.find((x) => x.hex === hex);
    if (!t) return [];
    const nowS = this.now() / 1000;
    const pts: TracePoint[] = [];
    let lap: number | undefined;
    for (let s = nowS - minutes * 60; s <= nowS; s += 8) {
      const st = stateAt(t, this.lastArea, s);
      pts.push({
        t: Math.round(s * 1000),
        lat: st.lat,
        lon: st.lon,
        altFt: Math.round(st.altFt),
        gsKt: t.speedKt,
        trackDeg: st.trackDeg,
        vrateFpm: st.vrateFpm,
        newLeg: lap !== undefined && st.lap !== lap ? true : undefined,
      });
      lap = st.lap;
    }
    return pts;
  }

  details(hex: string): AircraftDetails | undefined {
    const t = this.templates.find((x) => x.hex === hex);
    if (!t) return undefined;
    const airline = AIRLINES[t.callsign.slice(0, 3)];
    const route: FlightRoute | undefined = t.route
      ? {
          callsign: t.callsign,
          callsignIata: airline?.iata ? `${airline.iata}${t.callsign.slice(3)}` : undefined,
          airline,
          origin: AIRPORTS[t.route[0]],
          destination: AIRPORTS[t.route[1]],
          confidence: 'plausible',
          source: 'mock',
        }
      : undefined;
    return {
      hex,
      registration: t.reg,
      typeCode: t.type,
      type: t.desc,
      manufacturer: t.desc.split(' ')[0],
      owner: t.operator,
      ownerCountry: 'Australia',
      ownerCountryIso: 'AU',
      route,
      sources: ['mock'],
      fetchedAt: this.now(),
    };
  }
}
