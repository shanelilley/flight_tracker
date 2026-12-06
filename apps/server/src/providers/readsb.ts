import type { Aircraft, PositionSource } from '@flight-tracker/shared';

/** Aircraft object as served by readsb-based aggregators (adsb.fi, adsb.lol, …). */
export interface ReadsbAircraft {
  hex: string;
  type?: string;
  flight?: string;
  r?: string;
  t?: string;
  desc?: string;
  ownOp?: string;
  year?: string | number;
  alt_baro?: number | 'ground';
  alt_geom?: number;
  gs?: number;
  ias?: number;
  tas?: number;
  mach?: number;
  wd?: number;
  ws?: number;
  oat?: number;
  tat?: number;
  track?: number;
  track_rate?: number;
  roll?: number;
  mag_heading?: number;
  true_heading?: number;
  baro_rate?: number;
  geom_rate?: number;
  squawk?: string;
  emergency?: string;
  category?: string;
  nav_qnh?: number;
  nav_altitude_mcp?: number;
  nav_altitude_fms?: number;
  nav_heading?: number;
  nav_modes?: string[];
  lat?: number;
  lon?: number;
  seen_pos?: number;
  seen?: number;
  rssi?: number;
  messages?: number;
  dbFlags?: number;
  lastPosition?: { lat: number; lon: number; seen_pos: number };
}

export interface ReadsbResponse {
  ac?: ReadsbAircraft[] | null;
  aircraft?: ReadsbAircraft[] | null;
  now?: number;
  msg?: string;
}

const SOURCE_BY_TYPE: Record<string, PositionSource> = {
  adsb_icao: 'adsb',
  adsb_icao_nt: 'adsb',
  adsb_other: 'adsb',
  adsr_icao: 'adsr',
  adsr_other: 'adsr',
  tisb_icao: 'tisb',
  tisb_trackfile: 'tisb',
  tisb_other: 'tisb',
  mlat: 'mlat',
  mode_s: 'modes',
};

const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const str = (v: unknown): string | undefined => {
  if (typeof v !== 'string') return undefined;
  const t = v.trim();
  return t ? t : undefined;
};

/** Positions older than this are discarded even if the aggregator still lists the aircraft. */
const MAX_POSITION_AGE_S = 60;

export function normalizeReadsb(ac: ReadsbAircraft, nowMs: number, provider: string): Aircraft | null {
  if (!ac.hex) return null;
  let lat = num(ac.lat);
  let lon = num(ac.lon);
  let seenPos = num(ac.seen_pos) ?? num(ac.seen) ?? 0;
  if ((lat === undefined || lon === undefined) && ac.lastPosition) {
    lat = num(ac.lastPosition.lat);
    lon = num(ac.lastPosition.lon);
    seenPos = num(ac.lastPosition.seen_pos) ?? Infinity;
  }
  if (lat === undefined || lon === undefined || seenPos > MAX_POSITION_AGE_S) return null;

  const flags = ac.dbFlags ?? 0;
  const pia = (flags & 4) !== 0;
  const onGround = ac.alt_baro === 'ground';
  const yearNum = Number(ac.year);
  const typeCode = str(ac.t);

  return {
    hex: ac.hex.toLowerCase(),
    callsign: str(ac.flight),
    registration: pia ? undefined : str(ac.r),
    typeCode,
    typeDesc: str(ac.desc),
    operator: str(ac.ownOp),
    year: Number.isInteger(yearNum) && yearNum > 1900 ? yearNum : undefined,
    category: str(ac.category),
    lat,
    lon,
    altBaroFt: onGround ? undefined : num(ac.alt_baro),
    altGeomFt: num(ac.alt_geom),
    onGround,
    gsKt: num(ac.gs),
    iasKt: num(ac.ias),
    tasKt: num(ac.tas),
    mach: num(ac.mach),
    trackDeg: num(ac.track) ?? (onGround ? num(ac.true_heading) : undefined),
    trackRateDps: num(ac.track_rate),
    rollDeg: num(ac.roll),
    magHeadingDeg: num(ac.mag_heading),
    trueHeadingDeg: num(ac.true_heading),
    baroRateFpm: num(ac.baro_rate),
    geomRateFpm: num(ac.geom_rate),
    squawk: str(ac.squawk),
    emergency: str(ac.emergency),
    navAltitudeMcpFt: num(ac.nav_altitude_mcp),
    navAltitudeFmsFt: num(ac.nav_altitude_fms),
    navHeadingDeg: num(ac.nav_heading),
    navQnhHpa: num(ac.nav_qnh),
    navModes: Array.isArray(ac.nav_modes) && ac.nav_modes.length ? ac.nav_modes : undefined,
    windDirDeg: num(ac.wd),
    windKt: num(ac.ws),
    oatC: num(ac.oat),
    tatC: num(ac.tat),
    source: SOURCE_BY_TYPE[ac.type ?? ''] ?? 'other',
    posTime: Math.round(nowMs - seenPos * 1000),
    seenS: num(ac.seen),
    rssi: num(ac.rssi),
    messages: num(ac.messages),
    flags: {
      military: (flags & 1) !== 0 || undefined,
      interesting: (flags & 2) !== 0 || undefined,
      pia: pia || undefined,
      ladd: (flags & 8) !== 0 || undefined,
    },
    provider,
  };
}

export function normalizeReadsbResponse(
  body: ReadsbResponse | null,
  provider: string,
  fallbackNow: number,
): Aircraft[] {
  const list = body?.ac ?? body?.aircraft ?? [];
  const now = num(body?.now) ?? fallbackNow;
  const out: Aircraft[] = [];
  for (const ac of list) {
    const a = normalizeReadsb(ac, now, provider);
    if (a) out.push(a);
  }
  return out;
}
